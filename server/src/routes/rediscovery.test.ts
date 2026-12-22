import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";

const {
  getTransmissionsMock,
  getActiveMissionsMock,
  getBrokenPromisesMock,
  getOpportunitiesMock,
  getWeeklyRecapMock,
  generateIntelligenceMock,
} = vi.hoisted(() => ({
  getTransmissionsMock: vi.fn(),
  getActiveMissionsMock: vi.fn(),
  getBrokenPromisesMock: vi.fn(),
  getOpportunitiesMock: vi.fn(),
  getWeeklyRecapMock: vi.fn(),
  generateIntelligenceMock: vi.fn(),
}));

vi.mock("../middleware/auth.js", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.auth = { uid: "u-red" };
    next();
  },
}));
vi.mock("../services/rediscovery.js", () => ({
  getTieredRecommendations: getTransmissionsMock,
  getActiveMissions: getActiveMissionsMock,
  getBrokenPromises: getBrokenPromisesMock,
  getOpportunities: getOpportunitiesMock,
  getWeeklyRecap: getWeeklyRecapMock,
}));
vi.mock("../services/analytics.js", () => ({
  generateDashboardIntelligence: generateIntelligenceMock,
}));

import { rediscoveryRouter } from "./rediscovery.js";

const mkDoc = (id: string) => ({
  _id: { toString: () => id },
  ownerId: "u-red",
  type: "link",
  title: `Title ${id}`,
  description: "",
  categoryId: "general",
  favorite: false,
  archived: false,
  locked: false,
  intentType: "knowledge",
  actionStatus: "unopened",
  viewCount: 0,
  tags: [],
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-01T00:00:00Z"),
});

describe("rediscovery route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("GET /dashboard aggregates transmissions, missions, broken promises, opportunities, recap, and intelligence", async () => {
    getTransmissionsMock.mockResolvedValueOnce([{ resource: mkDoc("r1"), reason: "Recently searched" }]);
    getActiveMissionsMock.mockResolvedValueOnce([mkDoc("r2")]);
    getBrokenPromisesMock.mockResolvedValueOnce([mkDoc("r3")]);
    getOpportunitiesMock.mockResolvedValueOnce([mkDoc("r4")]);
    getWeeklyRecapMock.mockResolvedValueOnce({ savedThisWeek: 5, completedThisWeek: 2, openedThisWeek: 4 });
    generateIntelligenceMock.mockResolvedValueOnce({ summary: "Great focus" });

    const app = express();
    app.use("/api/rediscovery", rediscoveryRouter);

    const res = await request(app).get("/api/rediscovery/dashboard");
    expect(res.status).toBe(200);
    expect(res.body.transmissions[0].resource.id).toBe("r1");
    expect(res.body.transmissions[0].reason).toBe("Recently searched");
    expect(res.body.activeMissions[0].id).toBe("r2");
    expect(res.body.brokenPromises[0].id).toBe("r3");
    expect(res.body.opportunities[0].id).toBe("r4");
    expect(res.body.weeklyRecap.savedThisWeek).toBe(5);
    expect(res.body.intelligence.summary).toBe("Great focus");
  });
});
