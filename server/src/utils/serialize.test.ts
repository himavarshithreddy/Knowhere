import { describe, it, expect } from "vitest";
import { toIso, userToProfile, categoryToApi, resourceToApi } from "./serialize.js";

describe("serialize utils", () => {
  it("converts dates, strings, and nullish values in toIso", () => {
    const d = new Date("2026-01-01T12:00:00.000Z");
    expect(toIso(d)).toBe("2026-01-01T12:00:00.000Z");
    expect(toIso("2026-02-01T00:00:00.000Z")).toBe("2026-02-01T00:00:00.000Z");
    expect(toIso(null)).toBeNull();
    expect(toIso(undefined)).toBeNull();
  });

  it("serializes userToProfile with default preferences and vaultPin status", () => {
    const createdAt = new Date("2026-01-01T00:00:00.000Z");
    const profile = userToProfile({
      uid: "u1",
      displayName: "Alex",
      email: "alex@example.com",
      photoURL: null,
      onboardingComplete: true,
      vaultPin: "hashed-pin",
      preferences: {},
      createdAt,
      updatedAt: createdAt,
    } as any);

    expect(profile.hasVaultPin).toBe(true);
    expect(profile.photoURL).toBeNull();
    expect(profile.preferences).toEqual({
      density: "comfortable",
      view: "grid",
      lastCategoryId: undefined,
    });
  });

  it("serializes categoryToApi", () => {
    const d = new Date("2026-01-01T00:00:00.000Z");
    expect(
      categoryToApi({
        categoryId: "cat-1",
        name: "DSA",
        normalizedName: "dsa",
        order: 2,
        isDefault: true,
        createdAt: d,
        updatedAt: d,
      } as any)
    ).toEqual({
      id: "cat-1",
      name: "DSA",
      normalizedName: "dsa",
      order: 2,
      isDefault: true,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });
  });

  it("serializes resourceToApi with and without optional metadata/milestones", () => {
    const d = new Date("2026-01-01T00:00:00.000Z");
    const full = resourceToApi({
      _id: { toString: () => "res-1" },
      ownerId: "u1",
      type: "link",
      title: "Title",
      description: "Desc",
      aiDescription: "AI Desc",
      categoryId: "cat-1",
      url: "https://example.com",
      noteBody: null,
      metadata: {
        title: "Meta Title",
        description: null,
        siteName: "Example",
      },
      favorite: true,
      archived: false,
      locked: false,
      intentType: "mission",
      actionStatus: "in_progress",
      lastViewedAt: d,
      viewCount: 3,
      tags: ["dsa"],
      lastStatusChangeAt: d,
      targetDate: d,
      remindAt: null,
      milestones: [
        { id: "m1", text: "Step 1", completed: true },
        { _id: { toString: () => "m2" }, text: "Step 2", completed: false },
        { text: "Step 3", completed: false },
      ],
      deletedAt: null,
      createdAt: d,
      updatedAt: d,
    } as any);

    expect(full.id).toBe("res-1");
    expect(full.noteBody).toBeUndefined();
    expect(full.metadata).toEqual({
      title: "Meta Title",
      description: undefined,
      imageUrl: undefined,
      faviconUrl: undefined,
      siteName: "Example",
      author: undefined,
    });
    expect(full.milestones).toEqual([
      { id: "m1", text: "Step 1", completed: true },
      { id: "m2", text: "Step 2", completed: false },
      { id: "", text: "Step 3", completed: false },
    ]);

    const minimal = resourceToApi({
      _id: { toString: () => "res-2" },
      ownerId: "u1",
      type: "note",
      title: "Minimal",
      description: "",
      categoryId: "cat-1",
      favorite: false,
      archived: false,
      locked: false,
      intentType: "unclassified",
      actionStatus: "unopened",
      viewCount: 0,
      tags: [],
      createdAt: d,
      updatedAt: d,
    } as any);
    expect(minimal.metadata).toBeUndefined();
    expect(minimal.milestones).toEqual([]);
  });
});
