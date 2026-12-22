import { describe, it, expect } from "vitest";
import { appNavigations, trackNavigation } from "./navigation";

describe("navigation tracker", () => {
  it("increments appNavigations only when key changes", () => {
    const start = appNavigations;
    trackNavigation("page-a");
    expect(appNavigations).toBe(start + 1);
    trackNavigation("page-a");
    expect(appNavigations).toBe(start + 1);
    trackNavigation("page-b");
    expect(appNavigations).toBe(start + 2);
  });
});
