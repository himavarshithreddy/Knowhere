import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";

const { resFindMock, catFindMock, userFindOneMock } = vi.hoisted(() => ({
  resFindMock: vi.fn(),
  catFindMock: vi.fn(),
  userFindOneMock: vi.fn(),
}));

vi.mock("../middleware/auth.js", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.auth = { uid: "u-exp" };
    next();
  },
}));
vi.mock("../models/index.js", () => ({
  Resource: { find: resFindMock },
  Category: { find: catFindMock },
  User: { findOne: userFindOneMock },
}));

import { exportRouter } from "./export.js";

describe("export route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const d = new Date("2026-01-01T00:00:00Z");
    resFindMock.mockReturnValue({
      sort: vi.fn().mockResolvedValue([
        {
          _id: { toString: () => "r1" },
          ownerId: "u-exp",
          type: "note",
          title: "My Note",
          description: "Desc",
          categoryId: "general",
          favorite: false,
          archived: false,
          locked: false,
          intentType: "knowledge",
          actionStatus: "unopened",
          viewCount: 0,
          tags: [],
          createdAt: d,
          updatedAt: d,
        },
      ]),
    });
    catFindMock.mockReturnValue({
      sort: vi.fn().mockResolvedValue([
        { categoryId: "general", name: "General", normalizedName: "general", order: 0, isDefault: true, createdAt: d, updatedAt: d },
      ]),
    });
    userFindOneMock.mockResolvedValue({
      uid: "u-exp",
      displayName: "U",
      email: "u@example.com",
      onboardingComplete: true,
      preferences: {},
      createdAt: d,
      updatedAt: d,
    });
  });

  it("exports JSON by default and CSV when format=csv", async () => {
    const app = express();
    app.use("/api/export", exportRouter);

    const jsonRes = await request(app).get("/api/export");
    expect(jsonRes.status).toBe(200);
    expect(jsonRes.body.format).toBe("json");
    const parsed = JSON.parse(jsonRes.body.content);
    expect(parsed.resources).toHaveLength(1);
    expect(parsed.categories).toHaveLength(1);

    const csvRes = await request(app).get("/api/export?format=csv");
    expect(csvRes.status).toBe(200);
    expect(csvRes.body.format).toBe("csv");
    expect(csvRes.body.content).toContain('"My Note"');
  });
});
