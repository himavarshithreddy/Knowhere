import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";

const { getAdvancedAnalyticsMock, searchEventCreateMock } = vi.hoisted(() => ({
  getAdvancedAnalyticsMock: vi.fn(),
  searchEventCreateMock: vi.fn(),
}));

vi.mock("../middleware/auth.js", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.auth = { uid: "u-stats" };
    next();
  },
}));
vi.mock("../services/analytics.js", () => ({
  getAdvancedAnalytics: getAdvancedAnalyticsMock,
}));
vi.mock("../models/index.js", () => ({
  Resource: {},
  SearchEvent: { create: searchEventCreateMock },
}));

import { statsRouter } from "./stats.js";

describe("stats route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const makeApp = () => {
    const app = express();
    app.use(express.json());
    app.use("/api/stats", statsRouter);
    return app;
  };

  it("GET / returns advanced analytics", async () => {
    getAdvancedAnalyticsMock.mockResolvedValueOnce({ savedCount: 12 });
    const res = await request(makeApp()).get("/api/stats");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ savedCount: 12 });
  });

  it("POST /search logs valid search events and skips blank queries", async () => {
    searchEventCreateMock.mockResolvedValue({});
    const app = makeApp();

    await request(app).post("/api/stats/search").send({ query: "   " });
    expect(searchEventCreateMock).not.toHaveBeenCalled();

    const ok = await request(app).post("/api/stats/search").send({ query: "  redis  ", resultsCount: 4 });
    expect(ok.status).toBe(200);
    expect(searchEventCreateMock).toHaveBeenCalledWith({
      userId: "u-stats",
      query: "redis",
      resultsCount: 4,
    });
  });
});
