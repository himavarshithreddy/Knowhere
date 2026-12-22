import { describe, it, expect, vi, beforeEach } from "vitest";

const { findMock } = vi.hoisted(() => ({
  findMock: vi.fn(),
}));

vi.mock("../models/index.js", () => ({
  Resource: {
    find: findMock,
  },
}));

import { getInterestMap, getRelatedResources } from "./interests.js";

describe("interests service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns empty array when user has no resources", async () => {
    findMock.mockReturnValueOnce({ lean: vi.fn().mockResolvedValue([]) });
    expect(await getInterestMap("u1")).toEqual([]);
  });

  it("clusters resources by primary tag, marks recent activity, and sorts by count then recency", async () => {
    const now = Date.now();
    const recentDate = new Date(now - 2 * 24 * 60 * 60 * 1000);
    const oldDate = new Date(now - 40 * 24 * 60 * 60 * 1000);

    findMock.mockReturnValueOnce({
      lean: vi.fn().mockResolvedValue([
        { tags: ["DSA", "Graphs"], createdAt: recentDate },
        { tags: ["dsa", "DP"], createdAt: oldDate },
        { tags: ["React"], createdAt: oldDate },
        { tags: ["Redis"], createdAt: recentDate },
        { tags: [], createdAt: recentDate },
      ]),
    });

    const clusters = await getInterestMap("u1");
    expect(clusters).toHaveLength(3);
    expect(clusters[0]).toEqual({
      topic: "dsa",
      tags: ["dsa", "graphs", "dp"],
      resourceCount: 2,
      recentActivity: true,
    });
    expect(clusters[1].topic).toBe("redis");
    expect(clusters[2].topic).toBe("react");
  });

  it("returns empty array for getRelatedResources when tags empty, otherwise queries with excludeId", async () => {
    expect(await getRelatedResources("u1", [])).toEqual([]);

    const leanMock = vi.fn().mockResolvedValue([{ _id: "r2" }]);
    const limitMock = vi.fn().mockReturnValue({ lean: leanMock });
    const sortMock = vi.fn().mockReturnValue({ limit: limitMock });
    findMock.mockReturnValueOnce({ sort: sortMock });

    const related = await getRelatedResources("u1", ["dsa"], "r1");
    expect(related).toEqual([{ _id: "r2" }]);
    expect(findMock).toHaveBeenCalledWith({
      userId: "u1",
      deletedAt: null,
      tags: { $in: ["dsa"] },
      _id: { $ne: "r1" },
    });
  });
});
