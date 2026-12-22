import { describe, it, expect } from "vitest";
import type { Category, Resource } from "@knowhere/shared";
import { resourcesToCsv } from "./export.js";

describe("resourcesToCsv", () => {
  it("serializes headers, category names, escaped quotes, and nullish fields", () => {
    const categories: Category[] = [
      {
        id: "cat-1",
        name: 'Research & "AI"',
        normalizedName: "research ai",
        order: 0,
        isDefault: false,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
    ];
    const resources: Resource[] = [
      {
        id: "res-1",
        ownerId: "u1",
        type: "link",
        title: 'Paper "One"',
        description: "Line1",
        categoryId: "cat-1",
        url: "https://example.com",
        favorite: true,
        archived: false,
        locked: false,
        intentType: "knowledge",
        actionStatus: "saved",
        viewCount: 0,
        tags: [],
        lastViewedAt: null,
        lastStatusChangeAt: null,
        deletedAt: null,
        targetDate: null,
        remindAt: null,
        milestones: [],
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-02T00:00:00.000Z",
      },
      {
        id: "res-2",
        ownerId: "u1",
        type: "note",
        title: "Orphan cat",
        description: "",
        categoryId: "missing-cat",
        favorite: false,
        archived: true,
        locked: false,
        intentType: "unclassified",
        actionStatus: "completed",
        viewCount: 2,
        tags: [],
        lastViewedAt: null,
        lastStatusChangeAt: null,
        deletedAt: null,
        targetDate: null,
        remindAt: null,
        milestones: [],
        createdAt: "2026-01-03T00:00:00.000Z",
        updatedAt: "2026-01-03T00:00:00.000Z",
      },
    ];

    const csv = resourcesToCsv(resources, categories);
    const lines = csv.split("\n");
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe('"id","type","title","description","category","url","fileName","favorite","archived","deletedAt","createdAt","updatedAt"');
    expect(lines[1]).toContain('"Paper ""One"""');
    expect(lines[1]).toContain('"Research & ""AI"""');
    expect(lines[2]).toContain('"Orphan cat","",""');
  });
});
