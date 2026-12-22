import { describe, it, expect, vi, beforeEach } from "vitest";

const { resFindMock, interFindMock, createCompletionMock } = vi.hoisted(() => ({
  resFindMock: vi.fn(),
  interFindMock: vi.fn(),
  createCompletionMock: vi.fn(),
}));

vi.mock("../config.js", () => ({
  config: { openRouterKey: "or-key", llmModel: "google/gemini-3.5-flash-lite" },
}));
vi.mock("../models/index.js", () => ({
  Resource: { find: resFindMock },
  InteractionEvent: { find: interFindMock },
}));
vi.mock("../utils/ai.js", () => ({
  createChatCompletionWithDynamicTokens: createCompletionMock,
}));

import { getAdvancedAnalytics, generateDashboardIntelligence } from "./analytics.js";

describe("analytics service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("computes memory, intent, activation rate, and top interests", async () => {
    const now = Date.now();
    const oldDate = new Date(now - 100 * 24 * 60 * 60 * 1000);
    const recentDate = new Date(now - 2 * 24 * 60 * 60 * 1000);

    resFindMock.mockReturnValueOnce({
      lean: vi.fn().mockResolvedValue([
        { _id: "r1", intentType: "mission", actionStatus: "completed", createdAt: oldDate, tags: ["dsa", "react"] },
        { _id: "r2", intentType: "mission", actionStatus: "in_progress", createdAt: oldDate, tags: ["dsa"] },
        { _id: "r3", intentType: "idea", actionStatus: "saved", createdAt: oldDate, tags: ["saas"] },
        { _id: "r4", intentType: "knowledge", actionStatus: "saved", createdAt: recentDate, tags: ["dsa", "ai"] },
      ]),
    });
    interFindMock.mockReturnValueOnce({
      lean: vi.fn().mockResolvedValue([
        { resourceId: "r1", type: "open" },
        { resourceId: "r2", type: "build" },
        { resourceId: "r4", type: "rediscover_click" },
      ]),
    });

    const stats = await getAdvancedAnalytics("u1");
    expect(stats.savedCount).toBe(4);
    expect(stats.rediscoverClicks).toBe(1);
    expect(stats.projectsStarted).toBe(2);
    expect(stats.projectsCompleted).toBe(1);
    expect(stats.forgottenCount).toBe(2); // r2 & r3 have no 'open' interaction
    expect(stats.dormantIdeas).toBe(1);
    expect(stats.activationRate).toBe(50); // r1 completed + r2 build
    expect(stats.topInterests[0]).toBe("dsa");
  });

  it("returns null from generateDashboardIntelligence when savedCount < 3, otherwise parses JSON", async () => {
    resFindMock.mockReturnValueOnce({ lean: vi.fn().mockResolvedValue([{ _id: "r1", tags: [] }]) });
    interFindMock.mockReturnValueOnce({ lean: vi.fn().mockResolvedValue([]) });
    expect(await generateDashboardIntelligence("u1")).toBeNull();
    expect(createCompletionMock).not.toHaveBeenCalled();

    const d = new Date();
    resFindMock.mockReturnValueOnce({
      lean: vi.fn().mockResolvedValue([
        { _id: "r1", intentType: "knowledge", actionStatus: "saved", createdAt: d, tags: ["a"] },
        { _id: "r2", intentType: "knowledge", actionStatus: "saved", createdAt: d, tags: ["a"] },
        { _id: "r3", intentType: "knowledge", actionStatus: "saved", createdAt: d, tags: ["b"] },
      ]),
    });
    interFindMock.mockReturnValueOnce({ lean: vi.fn().mockResolvedValue([]) });
    createCompletionMock.mockResolvedValueOnce({
      choices: [{ message: { content: JSON.stringify({ summary: "Strong momentum", keyMetrics: [] }) } }],
    });

    const intel = await generateDashboardIntelligence("u1");
    expect(intel.summary).toBe("Strong momentum");
  });

  it("returns null gracefully if LLM call fails", async () => {
    const d = new Date();
    resFindMock.mockReturnValueOnce({
      lean: vi.fn().mockResolvedValue([
        { _id: "r1", createdAt: d, tags: [] },
        { _id: "r2", createdAt: d, tags: [] },
        { _id: "r3", createdAt: d, tags: [] },
      ]),
    });
    interFindMock.mockReturnValueOnce({ lean: vi.fn().mockResolvedValue([]) });
    createCompletionMock.mockRejectedValueOnce(new Error("AI outage"));

    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await generateDashboardIntelligence("u1")).toBeNull();
    errSpy.mockRestore();
  });
});
