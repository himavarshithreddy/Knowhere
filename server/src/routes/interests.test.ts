import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";

const { getInterestMapMock, getRelatedResourcesMock, findOneMock } = vi.hoisted(() => ({
  getInterestMapMock: vi.fn(),
  getRelatedResourcesMock: vi.fn(),
  findOneMock: vi.fn(),
}));

vi.mock("../middleware/auth.js", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.auth = { uid: "u-int" };
    next();
  },
}));
vi.mock("../services/interests.js", () => ({
  getInterestMap: getInterestMapMock,
  getRelatedResources: getRelatedResourcesMock,
}));
vi.mock("../models/index.js", () => ({
  Resource: { findOne: findOneMock },
}));

import { interestsRouter } from "./interests.js";

describe("interests route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const makeApp = () => {
    const app = express();
    app.use("/api/interests", interestsRouter);
    return app;
  };

  it("GET / returns interest clusters", async () => {
    getInterestMapMock.mockResolvedValueOnce([{ topic: "dsa", tags: ["dsa"], resourceCount: 3, recentActivity: true }]);
    const res = await request(makeApp()).get("/api/interests");
    expect(res.status).toBe(200);
    expect(res.body.interests).toHaveLength(1);
  });

  it("GET /:id/related handles 404 and returns serialized related resources", async () => {
    const app = makeApp();
    findOneMock.mockReturnValueOnce({ lean: vi.fn().mockResolvedValue(null) });
    expect((await request(app).get("/api/interests/missing/related")).status).toBe(404);

    const d = new Date("2026-01-01T00:00:00Z");
    findOneMock.mockReturnValueOnce({ lean: vi.fn().mockResolvedValue({ _id: "r1", tags: ["dsa"] }) });
    getRelatedResourcesMock.mockResolvedValueOnce([
      {
        _id: { toString: () => "r2" },
        ownerId: "u-int",
        type: "link",
        title: "Related",
        description: "",
        categoryId: "general",
        favorite: false,
        archived: false,
        locked: false,
        intentType: "knowledge",
        actionStatus: "unopened",
        viewCount: 0,
        tags: ["dsa"],
        createdAt: d,
        updatedAt: d,
      },
    ]);

    const res = await request(app).get("/api/interests/r1/related");
    expect(res.status).toBe(200);
    expect(res.body.related).toHaveLength(1);
    expect(res.body.related[0].id).toBe("r2");
  });
});
