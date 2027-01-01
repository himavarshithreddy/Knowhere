import { describe, expect, it } from "vitest";
import {
  COORDS_PATTERN,
  formatCoordsInput,
  generateCoords,
  generateCoordsSuggestions,
  instagramIntegrationStatusSchema,
  instagramPreferencesSchema,
  normalizeCategoryName,
  normalizeCoords,
  resourceSchema,
} from "./index.js";

describe("@knowhere/shared", () => {
  it("normalizes category names", () => {
    expect(normalizeCategoryName("  Design   Systems  ")).toBe("design systems");
  });

  it("generates and validates Coords", () => {
    const coords = generateCoords();
    expect(coords).toMatch(COORDS_PATTERN);
    expect(normalizeCoords(coords.toLowerCase().replace("-", ""))).toBe(coords);
    expect(normalizeCoords("invalid")).toBeNull();
  });

  it("generates unique Coords suggestions", () => {
    const suggestions = generateCoordsSuggestions(4);
    expect(suggestions).toHaveLength(4);
    expect(new Set(suggestions).size).toBe(4);
  });

  it("formats Coords input", () => {
    expect(formatCoordsInput("ab1234")).toBe("AB-1234");
    expect(formatCoordsInput("ab")).toBe("AB");
  });

  it("validates a minimal resource with defaults", () => {
    const parsed = resourceSchema.parse({
      id: "res-1",
      ownerId: "user-1",
      type: "note",
      title: "Test Note",
      categoryId: "cat-1",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });
    expect(parsed.intentType).toBe("unclassified");
    expect(parsed.actionStatus).toBe("saved");
    expect(parsed.milestones).toEqual([]);
  });

  it("validates Instagram schemas with defaults and optional resource source", () => {
    const prefs = instagramPreferencesSchema.parse({});
    expect(prefs).toEqual({
      autoSave: true,
      saveReels: true,
      savePosts: true,
      defaultCategoryId: null,
    });

    const status = instagramIntegrationStatusSchema.parse({
      configured: true,
      connected: false,
      instagramHandle: "knowhere.space",
      preferences: {},
    });
    expect(status.tokenStatus).toBe("unconfigured");
    expect(status.account).toBeNull();

    const igRes = resourceSchema.parse({
      id: "res-ig-1",
      ownerId: "user-1",
      type: "link",
      title: "Shared Reel",
      categoryId: "general",
      source: {
        platform: "instagram",
        ingestionMethod: "instagram_dm",
        contentType: "reel",
        mediaId: "18139494541428835",
        suppliedUrl: "https://lookaside.fbsbx.com/ig_messaging_cdn/?asset_id=1",
      },
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });
    expect(igRes.url).toBeUndefined();
    expect(igRes.source?.permalinkStatus).toBe("pending_resolution");
  });
});
