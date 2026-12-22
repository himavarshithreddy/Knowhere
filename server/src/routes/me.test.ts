import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";

const { userFindOneMock } = vi.hoisted(() => ({
  userFindOneMock: vi.fn(),
}));

vi.mock("../middleware/auth.js", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.auth = { uid: "u-me" };
    next();
  },
}));
vi.mock("../models/index.js", () => ({
  User: { findOne: userFindOneMock },
}));

import { meRouter } from "./me.js";

describe("me route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const makeApp = () => {
    const app = express();
    app.use(express.json());
    app.use("/api/me", meRouter);
    return app;
  };

  it("GET / returns 404 when user missing, or serialized profile", async () => {
    const app = makeApp();
    userFindOneMock.mockResolvedValueOnce(null);
    expect((await request(app).get("/api/me")).status).toBe(404);

    const d = new Date("2026-01-01T00:00:00Z");
    userFindOneMock.mockResolvedValueOnce({
      uid: "u-me",
      displayName: "Me",
      email: "me@test.com",
      onboardingComplete: false,
      preferences: {},
      createdAt: d,
      updatedAt: d,
    });
    const res = await request(app).get("/api/me");
    expect(res.status).toBe(200);
    expect(res.body.uid).toBe("u-me");
  });

  it("PATCH / updates onboardingComplete, valid timezone, ignores invalid timezone, and updates preferences", async () => {
    const app = makeApp();
    userFindOneMock.mockResolvedValueOnce(null);
    expect((await request(app).patch("/api/me").send({ onboardingComplete: true })).status).toBe(404);

    const d = new Date("2026-01-01T00:00:00Z");
    const save = vi.fn().mockResolvedValue(undefined);
    const user: any = {
      uid: "u-me",
      displayName: "Me",
      email: "me@test.com",
      onboardingComplete: false,
      timezone: "UTC",
      preferences: null,
      createdAt: d,
      updatedAt: d,
      save,
    };
    userFindOneMock.mockResolvedValueOnce(user);

    const res = await request(app).patch("/api/me").send({
      onboardingComplete: true,
      timezone: "Asia/Kolkata",
      preferences: { density: "compact", view: "list", lastCategoryId: "general" },
    });
    expect(res.status).toBe(200);
    expect(user.timezone).toBe("Asia/Kolkata");
    expect(user.onboardingComplete).toBe(true);
    expect(user.preferences).toEqual({ density: "compact", view: "list", lastCategoryId: "general" });

    userFindOneMock.mockResolvedValueOnce(user);
    await request(app).patch("/api/me").send({ timezone: "Invalid/Zone_XYZ" });
    expect(user.timezone).toBe("Asia/Kolkata");
  });
});
