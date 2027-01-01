import { describe, it, expect, vi, beforeEach } from "vitest";

const {
  categoryFindOneMock,
  resourceFindOneMock,
  createAndEnrichMock,
  linkFindOneMock,
  eventFindMock,
} = vi.hoisted(() => ({
  categoryFindOneMock: vi.fn(),
  resourceFindOneMock: vi.fn(),
  createAndEnrichMock: vi.fn(),
  linkFindOneMock: vi.fn(),
  eventFindMock: vi.fn(),
}));

vi.mock("../models/index.js", () => ({
  Category: { findOne: categoryFindOneMock },
  Resource: { findOne: resourceFindOneMock },
}));

vi.mock("../models/Instagram.js", () => ({
  InstagramAccountLink: { findOne: linkFindOneMock },
  InstagramInboundEvent: { find: eventFindMock },
}));

vi.mock("./resources.js", () => ({
  createAndEnrichResource: createAndEnrichMock,
}));

import {
  getInstagramActivityForUser,
  ingestInstagramEventToLibrary,
  updateInstagramPreferencesForUser,
} from "./instagramIngestion.js";

describe("instagramIngestion service (Phase 3)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("saves a shared Reel into the user library while keeping temporary CDN URLs separate from Resource.url", async () => {
    categoryFindOneMock.mockResolvedValueOnce({ categoryId: "general", isDefault: true });
    resourceFindOneMock.mockResolvedValueOnce(null);
    createAndEnrichMock.mockResolvedValueOnce({ _id: { toString: () => "res-ig-1" } });

    const outcome = await ingestInstagramEventToLibrary({
      link: {
        userId: "user-1",
        igsid: "ig-1",
        preferences: { autoSave: true, saveReels: true, savePosts: true, defaultCategoryId: null },
      } as any,
      event: {
        mid: "mid-1",
        igsid: "ig-1",
        receivedAt: new Date("2026-01-01T12:00:00Z"),
        normalizedItems: [
          {
            itemIndex: 0,
            kind: "reel",
            supported: true,
            mediaId: "18139494541428835",
            title: "System Design Basics",
            caption: "System Design Basics\nCaching strategies explained",
            suppliedUrl: "https://lookaside.fbsbx.com/ig_messaging_cdn/?asset_id=18139494541428835",
            canonicalUrl: null,
            rawType: "ig_reel",
            attachmentMetadata: { rawType: "ig_reel" },
          },
        ],
      } as any,
    });

    expect(outcome.status).toBe("saved");
    expect(outcome.resourceIds).toEqual(["res-ig-1"]);
    expect(outcome.replyText).toBe("Saved to your Knowhere library!");
    expect(createAndEnrichMock).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user-1",
        type: "link",
        categoryId: "general",
        url: undefined, // Temporary CDN URL must NOT be stored as permanent Resource.url
        updateLastCategory: false,
        source: expect.objectContaining({
          platform: "instagram",
          ingestionMethod: "instagram_dm",
          contentType: "reel",
          mediaId: "18139494541428835",
          messageId: "mid-1",
          suppliedUrl: "https://lookaside.fbsbx.com/ig_messaging_cdn/?asset_id=18139494541428835",
          permalinkStatus: "pending_resolution",
        }),
      })
    );
  });

  it("prevents duplicate resources by mediaId or canonicalUrl and returns duplicate message", async () => {
    categoryFindOneMock.mockResolvedValueOnce({ categoryId: "general", isDefault: true });
    resourceFindOneMock.mockResolvedValueOnce({ _id: { toString: () => "existing-res-1" } });

    const outcome = await ingestInstagramEventToLibrary({
      link: {
        userId: "user-1",
        igsid: "ig-1",
        preferences: { autoSave: true, saveReels: true, savePosts: true, defaultCategoryId: null },
      } as any,
      event: {
        mid: "mid-2",
        igsid: "ig-1",
        receivedAt: new Date(),
        normalizedItems: [
          {
            itemIndex: 0,
            kind: "post",
            supported: true,
            mediaId: "17999999",
            title: "Architecture Post",
            caption: null,
            suppliedUrl: "https://www.instagram.com/p/AbCd123/",
            canonicalUrl: "https://www.instagram.com/p/AbCd123/",
            rawType: "ig_post",
          },
        ],
      } as any,
    });

    expect(outcome.status).toBe("duplicate");
    expect(outcome.resourceIds).toEqual(["existing-res-1"]);
    expect(outcome.replyText).toBe("This content is already in your Knowhere library.");
    expect(createAndEnrichMock).not.toHaveBeenCalled();
  });

  it("respects autoSave, saveReels, savePosts, and defaultCategoryId preferences", async () => {
    const paused = await ingestInstagramEventToLibrary({
      link: {
        userId: "user-1",
        igsid: "ig-1",
        preferences: { autoSave: false, saveReels: true, savePosts: true, defaultCategoryId: null },
      } as any,
      event: {
        normalizedItems: [{ itemIndex: 0, kind: "reel", supported: true }],
      } as any,
    });
    expect(paused.status).toBe("skipped");
    expect(createAndEnrichMock).not.toHaveBeenCalled();

    const reelsDisabled = await ingestInstagramEventToLibrary({
      link: {
        userId: "user-1",
        igsid: "ig-1",
        preferences: { autoSave: true, saveReels: false, savePosts: true, defaultCategoryId: null },
      } as any,
      event: {
        normalizedItems: [{ itemIndex: 0, kind: "reel", supported: true }],
      } as any,
    });
    expect(reelsDisabled.status).toBe("skipped");
    expect(reelsDisabled.replyText).toMatch(/Reel saving is disabled/i);

    categoryFindOneMock.mockResolvedValueOnce({ categoryId: "cat-systems" });
    resourceFindOneMock.mockResolvedValueOnce(null);
    createAndEnrichMock.mockResolvedValueOnce({ _id: { toString: () => "res-post-1" } });

    const savedPost = await ingestInstagramEventToLibrary({
      link: {
        userId: "user-1",
        igsid: "ig-1",
        preferences: { autoSave: true, saveReels: false, savePosts: true, defaultCategoryId: "cat-systems" },
      } as any,
      event: {
        mid: "mid-3",
        igsid: "ig-1",
        receivedAt: new Date(),
        normalizedItems: [
          {
            itemIndex: 0,
            kind: "post",
            supported: true,
            mediaId: "555",
            title: "Post",
            canonicalUrl: "https://www.instagram.com/p/Xyz/",
            suppliedUrl: "https://www.instagram.com/p/Xyz/",
            rawType: "ig_post",
          },
        ],
      } as any,
    });
    expect(savedPost.status).toBe("saved");
    expect(createAndEnrichMock).toHaveBeenCalledWith(
      expect.objectContaining({
        categoryId: "cat-systems",
        url: "https://www.instagram.com/p/Xyz/",
      })
    );
  });

  it("updates preferences with cluster validation and lists user-isolated activity", async () => {
    const saveMock = vi.fn().mockResolvedValue(undefined);
    linkFindOneMock.mockResolvedValueOnce({
      userId: "user-1",
      preferences: { autoSave: true, saveReels: true, savePosts: true, defaultCategoryId: null },
      save: saveMock,
    });
    categoryFindOneMock.mockResolvedValueOnce({ categoryId: "cat-1" });

    const updated = await updateInstagramPreferencesForUser("user-1", {
      saveReels: false,
      defaultCategoryId: "cat-1",
    });
    expect(updated.saveReels).toBe(false);
    expect(updated.defaultCategoryId).toBe("cat-1");
    expect(saveMock).toHaveBeenCalled();

    const limitMock = vi.fn().mockResolvedValue([
      {
        _id: { toString: () => "ev-1" },
        mid: "m-1",
        classification: "reel",
        status: "failed",
        normalizedItems: [{ title: "My Reel", mediaId: "123" }],
        resourceIds: [],
        lastError: "Temporary failure",
        replyStatus: "sent",
        receivedAt: new Date("2026-01-01T00:00:00Z"),
        processedAt: null,
      },
    ]);
    const sortMock = vi.fn().mockReturnValue({ limit: limitMock });
    eventFindMock.mockReturnValueOnce({ sort: sortMock });

    const activity = await getInstagramActivityForUser("user-1");
    expect(activity).toHaveLength(1);
    expect(activity[0].canRetry).toBe(true);
    expect(activity[0].title).toBe("My Reel");
  });
});
