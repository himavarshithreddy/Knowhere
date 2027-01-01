import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const {
  eventCreateMock,
  eventFindOneAndUpdateMock,
  eventUpdateOneMock,
  eventFindMock,
  eventFindOneMock,
  linkFindOneMock,
  redeemMock,
  sendTextMock,
} = vi.hoisted(() => ({
  eventCreateMock: vi.fn(),
  eventFindOneAndUpdateMock: vi.fn(),
  eventUpdateOneMock: vi.fn(),
  eventFindMock: vi.fn(),
  eventFindOneMock: vi.fn(),
  linkFindOneMock: vi.fn(),
  redeemMock: vi.fn(),
  sendTextMock: vi.fn(),
}));

vi.mock("../models/Instagram.js", () => ({
  InstagramInboundEvent: {
    create: eventCreateMock,
    findOneAndUpdate: eventFindOneAndUpdateMock,
    updateOne: eventUpdateOneMock,
    find: eventFindMock,
    findOne: eventFindOneMock,
  },
  InstagramAccountLink: {
    findOne: linkFindOneMock,
  },
}));

vi.mock("./instagramLinking.js", async () => {
  const actual = await vi.importActual<typeof import("./instagramLinking.js")>("./instagramLinking.js");
  return {
    ...actual,
    redeemPairingCode: redeemMock,
  };
});

vi.mock("./instagramClient.js", () => ({
  sendInstagramTextMessage: sendTextMock,
}));

import {
  ingestWebhookPayload,
  processInboundEvent,
  retryInstagramEventForUser,
  setInstagramContentSaveHandler,
} from "./instagramProcessor.js";

describe("instagramProcessor service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setInstagramContentSaveHandler(null);
    eventUpdateOneMock.mockResolvedValue({});
    sendTextMock.mockResolvedValue({ sent: true, status: "sent" });
  });

  afterEach(() => {
    setInstagramContentSaveHandler(null);
  });

  it("persists incoming events idempotently and deduplicates repeated deliveries", async () => {
    eventCreateMock
      .mockResolvedValueOnce({ _id: { toString: () => "ev-1" } })
      .mockRejectedValueOnce({ code: 11000 });
    eventFindOneAndUpdateMock.mockResolvedValue(null);

    const payload = {
      object: "instagram",
      entry: [
        {
          id: "ig-official",
          messaging: [
            {
              sender: { id: "ig-1" },
              recipient: { id: "ig-official" },
              timestamp: 1740000000000,
              message: { mid: "mid-1", text: "Hello" },
            },
            {
              sender: { id: "ig-1" },
              recipient: { id: "ig-official" },
              timestamp: 1740000000000,
              message: { mid: "mid-1", text: "Hello" },
            },
          ],
        },
      ],
    };

    const res = await ingestWebhookPayload(payload);
    expect(res.receivedCount).toBe(2);
    expect(res.queuedCount).toBe(1);
    expect(res.duplicateCount).toBe(1);
  });

  it("handles unlinked senders, ordinary text, unsupported attachments, and content handler", async () => {
    // 1. Unlinked sender
    eventFindOneAndUpdateMock.mockResolvedValueOnce({
      _id: "ev-unlinked",
      igsid: "ig-new",
      classification: "reel",
      receivedAt: new Date(),
    });
    linkFindOneMock.mockResolvedValueOnce(null);
    await processInboundEvent("ev-unlinked");
    expect(eventUpdateOneMock).toHaveBeenCalledWith(
      { _id: "ev-unlinked" },
      expect.objectContaining({ $set: expect.objectContaining({ status: "unlinked" }) })
    );
    expect(sendTextMock).toHaveBeenCalledWith("ig-new", expect.stringMatching(/isn't connected/i), expect.any(Object));

    // 2. Ordinary text for linked user
    const saveLinkMock = vi.fn().mockResolvedValue(undefined);
    eventFindOneAndUpdateMock.mockResolvedValueOnce({
      _id: "ev-text",
      igsid: "ig-1",
      classification: "text",
      receivedAt: new Date(),
    });
    linkFindOneMock.mockResolvedValueOnce({ userId: "u-1", igsid: "ig-1", save: saveLinkMock });
    await processInboundEvent("ev-text");
    expect(eventUpdateOneMock).toHaveBeenCalledWith(
      { _id: "ev-text" },
      expect.objectContaining({ $set: expect.objectContaining({ status: "processed" }) })
    );

    // 3. Direct video attachment classified as media_video -> unsupported response
    eventFindOneAndUpdateMock.mockResolvedValueOnce({
      _id: "ev-vid",
      igsid: "ig-1",
      classification: "media_video",
      receivedAt: new Date(),
    });
    linkFindOneMock.mockResolvedValueOnce({ userId: "u-1", igsid: "ig-1", save: saveLinkMock });
    await processInboundEvent("ev-vid");
    expect(eventUpdateOneMock).toHaveBeenCalledWith(
      { _id: "ev-vid" },
      expect.objectContaining({ $set: expect.objectContaining({ status: "unsupported" }) })
    );
    expect(sendTextMock).toHaveBeenCalledWith("ig-1", "I received your content, but this type isn't supported yet.", expect.any(Object));

    // 4. Supported Reel delegated to content handler
    setInstagramContentSaveHandler(async () => ({
      status: "saved",
      resourceIds: ["res-99"],
      replyText: "Saved to your Knowhere library!",
    }));
    eventFindOneAndUpdateMock.mockResolvedValueOnce({
      _id: "ev-reel",
      igsid: "ig-1",
      classification: "reel",
      receivedAt: new Date(),
    });
    linkFindOneMock.mockResolvedValueOnce({ userId: "u-1", igsid: "ig-1", save: saveLinkMock });
    await processInboundEvent("ev-reel");
    expect(eventUpdateOneMock).toHaveBeenCalledWith(
      { _id: "ev-reel" },
      expect.objectContaining({
        $set: expect.objectContaining({ status: "saved", resourceIds: ["res-99"] }),
      })
    );
  });

  it("retries transient failures with exponential backoff and moves to dead_letter after max attempts", async () => {
    setInstagramContentSaveHandler(async () => {
      throw new Error("Temporary DB timeout");
    });

    eventFindOneAndUpdateMock.mockResolvedValueOnce({
      _id: "ev-fail-1",
      igsid: "ig-1",
      classification: "reel",
      attempts: 0,
      maxAttempts: 5,
      receivedAt: new Date(),
    });
    linkFindOneMock.mockResolvedValueOnce({ userId: "u-1", igsid: "ig-1", save: vi.fn().mockResolvedValue(undefined) });

    await processInboundEvent("ev-fail-1");
    expect(eventUpdateOneMock).toHaveBeenCalledWith(
      { _id: "ev-fail-1" },
      expect.objectContaining({
        $set: expect.objectContaining({
          status: "failed",
          attempts: 1,
          lastError: "Temporary DB timeout",
        }),
      })
    );
    expect(sendTextMock).toHaveBeenCalledWith(
      "ig-1",
      "I received your content, but couldn't save it right now. I'll retry processing it.",
      expect.any(Object)
    );

    eventFindOneAndUpdateMock.mockResolvedValueOnce({
      _id: "ev-fail-5",
      igsid: "ig-1",
      classification: "reel",
      attempts: 4,
      maxAttempts: 5,
      receivedAt: new Date(),
    });
    linkFindOneMock.mockResolvedValueOnce({ userId: "u-1", igsid: "ig-1", save: vi.fn().mockResolvedValue(undefined) });

    await processInboundEvent("ev-fail-5");
    expect(eventUpdateOneMock).toHaveBeenCalledWith(
      { _id: "ev-fail-5" },
      expect.objectContaining({
        $set: expect.objectContaining({
          status: "dead_letter",
          attempts: 5,
          nextRetryAt: null,
        }),
      })
    );
  });

  it("allows user-scoped retry of failed events", async () => {
    eventFindOneMock.mockResolvedValueOnce({
      _id: { toString: () => "ev-1" },
      userId: "u-1",
      status: "failed",
    });
    eventFindOneAndUpdateMock.mockResolvedValue(null);

    const res = await retryInstagramEventForUser("ev-1", "u-1");
    expect(res).toEqual({ ok: true, status: "queued" });
    expect(eventUpdateOneMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ $set: expect.objectContaining({ status: "queued", attempts: 0 }) })
    );
  });
});
