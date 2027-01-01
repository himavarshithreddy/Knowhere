import { describe, it, expect } from "vitest";
import { normalizeCanonicalInstagramUrl, parseInstagramWebhookPayload } from "./instagramParser.js";

describe("instagramParser service", () => {
  it("distinguishes shared Reels, shared posts, direct video attachments, images, unsupported, and text", () => {
    const payload = {
      object: "instagram",
      entry: [
        {
          id: "ig-official",
          time: 1740000000000,
          messaging: [
            {
              sender: { id: "user-1" },
              recipient: { id: "ig-official" },
              timestamp: 1740000001000,
              message: {
                mid: "mid-reel-1",
                attachments: [
                  {
                    type: "ig_reel",
                    payload: {
                      ig_post_media_id: "18139494541428835",
                      title: "Great DSA breakdown",
                      url: "https://lookaside.fbsbx.com/ig_messaging_cdn/?asset_id=18139494541428835",
                    },
                  },
                ],
              },
            },
            {
              sender: { id: "user-1" },
              recipient: { id: "ig-official" },
              timestamp: 1740000002000,
              message: {
                mid: "mid-post-1",
                attachments: [
                  {
                    type: "ig_post",
                    payload: {
                      media_id: "17999999999999",
                      title: "Architecture diagram",
                      url: "https://lookaside.fbsbx.com/ig_messaging_cdn/?asset_id=17999999999999",
                    },
                  },
                ],
              },
            },
            {
              sender: { id: "user-1" },
              recipient: { id: "ig-official" },
              timestamp: 1740000003000,
              message: {
                mid: "mid-video-direct",
                attachments: [
                  {
                    type: "video",
                    payload: {
                      url: "https://lookaside.fbsbx.com/ig_messaging_cdn/?asset_id=direct-vid",
                    },
                  },
                ],
              },
            },
            {
              sender: { id: "user-1" },
              recipient: { id: "ig-official" },
              timestamp: 1740000004000,
              message: {
                mid: "mid-image-direct",
                attachments: [
                  {
                    type: "image",
                    payload: {
                      url: "https://lookaside.fbsbx.com/ig_messaging_cdn/?asset_id=direct-img",
                    },
                  },
                ],
              },
            },
            {
              sender: { id: "user-1" },
              recipient: { id: "ig-official" },
              timestamp: 1740000005000,
              message: {
                mid: "mid-sticker",
                attachments: [{ type: "like_heart", payload: {} }],
              },
            },
            {
              sender: { id: "user-1" },
              recipient: { id: "ig-official" },
              timestamp: 1740000006000,
              message: {
                mid: "mid-text",
                text: "Hey there!",
              },
            },
          ],
        },
      ],
    };

    const events = parseInstagramWebhookPayload(payload);
    expect(events).toHaveLength(6);

    expect(events[0].classification).toBe("reel");
    expect(events[0].normalizedItems[0].supported).toBe(true);
    expect(events[0].normalizedItems[0].mediaId).toBe("18139494541428835");
    expect(events[0].normalizedItems[0].canonicalUrl).toBeNull();
    expect(events[0].normalizedItems[0].suppliedUrl).toContain("lookaside.fbsbx.com");

    expect(events[1].classification).toBe("post");
    expect(events[1].normalizedItems[0].supported).toBe(true);
    expect(events[1].normalizedItems[0].mediaId).toBe("17999999999999");

    // Direct video attachment must NOT be assumed to be a Reel
    expect(events[2].classification).toBe("media_video");
    expect(events[2].normalizedItems[0].kind).toBe("media_video");
    expect(events[2].normalizedItems[0].supported).toBe(false);
    expect(events[2].normalizedItems[0].supportedMediaAttachment).toBe(true);

    expect(events[3].classification).toBe("media_image");
    expect(events[3].normalizedItems[0].supportedMediaAttachment).toBe(true);

    expect(events[4].classification).toBe("unsupported");
    expect(events[5].classification).toBe("text");
  });

  it("handles multiple attachments, canonical IG URLs in text, and non-content events", () => {
    const payload = {
      object: "instagram",
      entry: [
        {
          id: "ig-official",
          messaging: [
            {
              sender: { id: "ig-official" },
              recipient: { id: "user-1" },
              timestamp: 1740000001000,
              message: { mid: "mid-echo", text: "Saved!", is_echo: true },
            },
            {
              sender: { id: "user-1" },
              recipient: { id: "ig-official" },
              timestamp: 1740000002000,
              read: { watermark: 1740000001500 },
            },
            {
              sender: { id: "user-1" },
              recipient: { id: "ig-official" },
              timestamp: 1740000003000,
              reaction: { mid: "mid-1", action: "react", emoji: "❤️" },
            },
            {
              sender: { id: "user-1" },
              recipient: { id: "ig-official" },
              timestamp: 1740000004000,
              message: {
                mid: "mid-multi",
                attachments: [
                  { type: "ig_post", payload: { ig_post_media_id: "111", url: "https://www.instagram.com/reel/CxYz123/?igsh=abc" } },
                  { type: "ig_post", payload: { ig_post_media_id: "222", url: "https://www.instagram.com/p/AbCd456/" } },
                ],
              },
            },
            {
              sender: { id: "user-1" },
              recipient: { id: "ig-official" },
              timestamp: 1740000005000,
              message: {
                mid: "mid-text-url",
                text: "Check this out https://instagram.com/reels/Zyx987/?utm_source=ig",
              },
            },
          ],
        },
      ],
    };

    const events = parseInstagramWebhookPayload(payload);
    expect(events).toHaveLength(5);
    expect(events[0].eventKind).toBe("echo");
    expect(events[0].classification).toBe("non_content");
    expect(events[1].eventKind).toBe("read");
    expect(events[1].classification).toBe("non_content");
    expect(events[2].eventKind).toBe("reaction");
    expect(events[2].classification).toBe("non_content");

    expect(events[3].classification).toBe("reel");
    expect(events[3].normalizedItems).toHaveLength(2);
    expect(events[3].normalizedItems[0].kind).toBe("reel");
    expect(events[3].normalizedItems[0].canonicalUrl).toBe("https://www.instagram.com/reel/CxYz123/");
    expect(events[3].normalizedItems[1].kind).toBe("post");
    expect(events[3].normalizedItems[1].canonicalUrl).toBe("https://www.instagram.com/p/AbCd456/");

    expect(events[4].classification).toBe("reel");
    expect(events[4].normalizedItems[0].canonicalUrl).toBe("https://www.instagram.com/reel/Zyx987/");
    expect(normalizeCanonicalInstagramUrl("https://lookaside.fbsbx.com/ig_messaging_cdn/?asset_id=1")).toBeNull();
  });
});
