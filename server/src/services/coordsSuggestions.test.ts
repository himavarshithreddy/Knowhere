import { describe, it, expect, vi, beforeEach } from "vitest";

const { findOneMock, generateCoordsMock } = vi.hoisted(() => ({
  findOneMock: vi.fn(),
  generateCoordsMock: vi.fn(),
}));

vi.mock("@knowhere/shared", () => ({
  generateCoords: generateCoordsMock,
}));
vi.mock("../models/index.js", () => ({
  User: { findOne: findOneMock },
}));
vi.mock("./coords.js", () => ({
  coordsLookup: (c: string) => `lk_${c}`,
}));

import { findAvailableCoords, pickAvailableCoords } from "./coordsSuggestions.js";

describe("coordsSuggestions service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("skips duplicate and taken coords until requested count is met", async () => {
    generateCoordsMock
      .mockReturnValueOnce("AA-1111")
      .mockReturnValueOnce("AA-1111")
      .mockReturnValueOnce("BB-2222")
      .mockReturnValueOnce("CC-3333");
    findOneMock
      .mockResolvedValueOnce({ uid: "taken" })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);

    const list = await findAvailableCoords(2, 10);
    expect(list).toEqual(["BB-2222", "CC-3333"]);
  });

  it("pickAvailableCoords returns one coords or throws when none found", async () => {
    generateCoordsMock.mockReturnValue("DD-4444");
    findOneMock.mockResolvedValueOnce(null);
    expect(await pickAvailableCoords(5)).toBe("DD-4444");

    findOneMock.mockResolvedValue({ uid: "taken" });
    await expect(pickAvailableCoords(2)).rejects.toThrow("Could not find available Coords");
  });
});
