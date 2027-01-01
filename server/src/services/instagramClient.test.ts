import crypto from "node:crypto";
import { describe, it, expect, vi, beforeEach } from "vitest";

const { getTokenMock, markInvalidMock } = vi.hoisted(() => ({
  getTokenMock: vi.fn(),
  markInvalidMock: vi.fn(),
}));

vi.mock("../config.js", () => ({
  config: {
    instagramAppSecret: "secret-123",
    instagramWebhookVerifyToken: "verify-123",
    instagramAccountId: "ig-acct-99",
    instagramGraphBaseUrl: "https://graph.instagram.com",
    instagramGraphVersion: "v21.0",
  },
}));

vi.mock("./instagramToken.js", () => ({
  getActiveInstagramAccessToken: getTokenMock,
  markInstagramTokenInvalid: markInvalidMock,
}));

import {
  fetchInstagramUserProfile,
  isWithinMessagingWindow,
  sendInstagramTextMessage,
  verifyMetaWebhookChallenge,
  verifyMetaWebhookSignature,
} from "./instagramClient.js";

describe("instagramClient service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
    markInvalidMock.mockResolvedValue(undefined);
  });

  it("verifies webhook HMAC signature and GET challenge safely", () => {
    const body = Buffer.from('{"object":"instagram"}', "utf8");
    const validSig = `sha256=${crypto.createHmac("sha256", "secret-123").update(body).digest("hex")}`;

    expect(verifyMetaWebhookSignature(body, validSig)).toBe(true);
    expect(verifyMetaWebhookSignature(body, "sha256=bad")).toBe(false);
    expect(verifyMetaWebhookSignature(body, undefined)).toBe(false);

    expect(verifyMetaWebhookChallenge({ mode: "subscribe", verifyToken: "verify-123", challenge: "abc" })).toEqual({
      valid: true,
      challenge: "abc",
    });
    expect(verifyMetaWebhookChallenge({ mode: "subscribe", verifyToken: "wrong", challenge: "abc" })).toEqual({
      valid: false,
    });
  });

  it("enforces 24-hour messaging window and sends messages via Meta Graph API", async () => {
    const expiredTs = new Date(Date.now() - 25 * 60 * 60 * 1000);
    expect(isWithinMessagingWindow(expiredTs)).toBe(false);

    const skipped = await sendInstagramTextMessage("ig-user-1", "Hello", { lastInteractionAt: expiredTs });
    expect(skipped.status).toBe("skipped_window");
    expect(skipped.sent).toBe(false);

    getTokenMock.mockResolvedValueOnce("live-ig-token");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ message_id: "mid.out.1" }),
    }));

    const sent = await sendInstagramTextMessage("ig-user-1", "Saved!", { lastInteractionAt: new Date() });
    expect(sent.sent).toBe(true);
    expect(sent.messageId).toBe("mid.out.1");
  });

  it("handles OAuth 190 token invalidation, window error subcode, and 5xx transient errors", async () => {
    getTokenMock.mockResolvedValueOnce("bad-token");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 400,
      json: async () => ({ error: { message: "Invalid OAuth token", code: 190 } }),
    }));

    const badTokenRes = await sendInstagramTextMessage("ig-user-1", "Hi");
    expect(badTokenRes.sent).toBe(false);
    expect(badTokenRes.transient).toBe(false);
    expect(markInvalidMock).toHaveBeenCalled();

    getTokenMock.mockResolvedValueOnce("live-token");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 400,
      json: async () => ({ error: { message: "Outside allowed window", error_subcode: 2018278 } }),
    }));
    const winRes = await sendInstagramTextMessage("ig-user-1", "Hi");
    expect(winRes.status).toBe("skipped_window");

    getTokenMock.mockResolvedValueOnce("live-token");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 503,
      json: async () => ({ error: { message: "Temporarily unavailable" } }),
    }));
    const retryRes = await sendInstagramTextMessage("ig-user-1", "Hi");
    expect(retryRes.transient).toBe(true);
  });

  it("fetches Instagram user profile safely and returns null on failure", async () => {
    getTokenMock.mockResolvedValueOnce("live-token");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ id: "ig-u1", username: "siddu", name: "Siddu", profile_pic: "https://cdn.example/a.jpg" }),
    }));
    const profile = await fetchInstagramUserProfile("ig-u1");
    expect(profile).toEqual({
      igsid: "ig-u1",
      username: "siddu",
      displayName: "Siddu",
      profilePicUrl: "https://cdn.example/a.jpg",
    });

    getTokenMock.mockResolvedValueOnce("live-token");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce({ ok: false, status: 404 }));
    expect(await fetchInstagramUserProfile("ig-u1")).toBeNull();
  });
});
