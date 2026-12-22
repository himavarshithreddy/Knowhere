import { describe, it, expect } from "vitest";
import {
  parseCoords,
  coordsLookup,
  hashCoords,
  verifyCoords,
  generateCoords,
  createCoordsUserId,
} from "./coords.js";

describe("coords service", () => {
  it("normalizes and looks up coords deterministically", () => {
    const normalized = parseCoords("ab 1234");
    expect(normalized).toBe("AB-1234");
    expect(coordsLookup("AB-1234")).toBe(coordsLookup(normalized!));
    expect(coordsLookup("AB-1234")).not.toBe(coordsLookup("CD-1234"));
    expect(coordsLookup("AB-1234")).toHaveLength(64);
  });

  it("hashes and verifies coords via bcrypt", async () => {
    const hash = await hashCoords("XY-9876");
    expect(await verifyCoords("XY-9876", hash)).toBe(true);
    expect(await verifyCoords("XY-0000", hash)).toBe(false);
  });

  it("generates valid coords format and coords_ user IDs", () => {
    const coords = generateCoords();
    expect(coords).toMatch(/^[A-Z]{2}-\d{4}$/);
    const uid = createCoordsUserId();
    expect(uid).toMatch(/^coords_[0-9a-f-]{36}$/);
  });
});
