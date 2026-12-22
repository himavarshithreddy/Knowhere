import { describe, it, expect } from "vitest";
import {
  isProfilePreviewImage,
  isXStatusUrl,
  isLinkedInPostUrl,
  isSocialPostUrl,
  metadataPreviewImage,
  metadataPreviewText,
  resourcePreviewUrl,
  resourcePreviewText,
} from "./preview";

describe("preview helpers", () => {
  it("detects profile images, X status URLs, and LinkedIn post URLs", () => {
    expect(isProfilePreviewImage(undefined)).toBe(false);
    expect(isProfilePreviewImage("https://pbs.twimg.com/profile_images/1/a.jpg")).toBe(true);
    expect(isProfilePreviewImage("https://media.licdn.com/dms/image/profile-displayphoto-shrink/1.jpg")).toBe(true);
    expect(isProfilePreviewImage("https://cdn.example.com/banner.png")).toBe(false);

    expect(isXStatusUrl("https://x.com/alice/status/12345")).toBe(true);
    expect(isXStatusUrl("https://twitter.com/alice")).toBe(false);
    expect(isXStatusUrl("bad-url")).toBe(false);

    expect(isLinkedInPostUrl("https://www.linkedin.com/posts/alice_ai-123")).toBe(true);
    expect(isLinkedInPostUrl("https://www.linkedin.com/in/alice")).toBe(false);
    expect(isLinkedInPostUrl("bad-url")).toBe(false);

    expect(isSocialPostUrl("https://x.com/alice/status/1")).toBe(true);
    expect(isSocialPostUrl("https://example.com")).toBe(false);
  });

  it("picks preview image and preview text for links, social posts, images, and notes", () => {
    expect(metadataPreviewImage({ imageUrl: "https://pbs.twimg.com/profile_images/x.png" })).toBeUndefined();
    expect(metadataPreviewImage({ imageUrl: "https://cdn.example.com/img.png" }, "https://x.com/a/status/1")).toBeUndefined();
    expect(metadataPreviewImage({ imageUrl: "https://cdn.example.com/img.png" }, "https://example.com")).toBe(
      "https://cdn.example.com/img.png"
    );

    expect(metadataPreviewText({ description: "  Tweet body  " }, "https://x.com/a/status/1")).toBe("Tweet body");
    expect(metadataPreviewText({ description: "Article" }, "https://example.com")).toBeUndefined();

    expect(resourcePreviewUrl({ type: "image", downloadUrl: "/api/files/1.png" } as any)).toBe("/api/files/1.png");
    expect(resourcePreviewUrl({ type: "link", url: "https://example.com", metadata: { imageUrl: "https://cdn/a.png" } } as any)).toBe(
      "https://cdn/a.png"
    );

    expect(resourcePreviewText({ type: "note", noteBody: "\nFirst line\nSecond line" } as any)).toBe("First line");
    expect(resourcePreviewText({ type: "link", url: "https://example.com", metadata: { description: " Summary " } } as any)).toBe(
      "Summary"
    );
  });
});
