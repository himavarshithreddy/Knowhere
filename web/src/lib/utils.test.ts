import { describe, it, expect } from "vitest";
import {
  hydrateResource,
  hydrateCategory,
  resourceDisplayTitle,
  searchResources,
  relativeDate,
  categoryHue,
} from "./utils";

describe("web utils", () => {
  it("hydrates resources and categories", () => {
    const r = hydrateResource({ id: "1", title: "A" } as any);
    expect(r.deletedAt).toBeNull();
    const c = hydrateCategory({ id: "c1", name: "General" } as any);
    expect(c.name).toBe("General");
  });

  it("resolves display title from title, metadata, URL host, fileName, noteBody, or Untitled", () => {
    expect(resourceDisplayTitle({ title: "Explicit" } as any)).toBe("Explicit");
    expect(resourceDisplayTitle({ type: "link", url: "https://www.bytebytego.com/post" } as any)).toBe("bytebytego.com");
    expect(resourceDisplayTitle({ type: "file", fileName: "notes.pdf" } as any)).toBe("notes");
    expect(resourceDisplayTitle({ type: "note", noteBody: "  \nHello world\nMore" } as any)).toBe("Hello world");
    expect(resourceDisplayTitle({ type: "note" } as any)).toBe("Untitled");
  });

  it("searches resources across fields, categories, and tags", () => {
    const categories = [{ id: "cat-1", name: "System Design" }] as any;
    const items = [
      { id: "1", title: "Caching", categoryId: "cat-1", tags: ["redis"] },
      { id: "2", title: "React Hooks", categoryId: "general", tags: ["frontend"] },
    ] as any;

    expect(searchResources(items, "", categories)).toHaveLength(2);
    expect(searchResources(items, "system design", categories).map((r) => r.id)).toEqual(["1"]);
    expect(searchResources(items, "frontend", categories).map((r) => r.id)).toEqual(["2"]);
  });

  it("formats relative dates and deterministic categoryHue", () => {
    expect(relativeDate(new Date().toISOString())).toBe("today");
    const twoDaysAgo = new Date(Date.now() - 2 * 86_400_000).toISOString();
    expect(relativeDate(twoDaysAgo)).toContain("2 days ago");

    const h1 = categoryHue("Systems");
    expect(h1).toBe(categoryHue("Systems"));
    expect(h1).toBeGreaterThanOrEqual(0);
    expect(h1).toBeLessThan(360);
  });
});
