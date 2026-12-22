import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  getTieredRecommendations,
  getDailyFallbackNotification,
  getActiveMissions,
  getBrokenPromises,
  getOpportunities,
  getWeeklyRecap,
} from "./rediscovery.js";
import { Resource, InteractionEvent, SearchEvent } from "../models/index.js";
import { NotificationLedger } from "../models/EventLog.js";
import * as searchModule from "./search.js";

vi.mock("../models/index.js", () => ({
  Resource: {
    find: vi.fn(),
  },
  InteractionEvent: {
    find: vi.fn(),
  },
  SearchEvent: {
    find: vi.fn(),
  },
}));

vi.mock("../models/EventLog.js", () => ({
  NotificationLedger: {
    find: vi.fn().mockReturnValue({ sort: vi.fn().mockReturnValue({ limit: vi.fn().mockResolvedValue([]) }) }),
  },
}));

vi.mock("./search.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./search.js")>();
  return {
    ...actual,
    semanticSearch: vi.fn().mockResolvedValue([]),
  };
});

describe("Rediscovery Service", () => {
  const userId = "user1";
  const now = Date.now();
  const dayMs = 86_400_000;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("excludes locked Vault items in Resource.find query", async () => {
    vi.mocked(Resource.find).mockReturnValue({ lean: vi.fn().mockResolvedValue([]) } as any);
    vi.mocked(InteractionEvent.find).mockReturnValue({ lean: vi.fn().mockResolvedValue([]) } as any);
    vi.mocked(SearchEvent.find).mockReturnValue({
      sort: vi.fn().mockReturnValue({ limit: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([]) }) }),
    } as any);

    await getTieredRecommendations(userId);

    expect(Resource.find).toHaveBeenCalledWith({
      userId,
      deletedAt: null,
      archived: false,
      locked: { $ne: true },
    });
  });

  it("matches normalized repeated search terms (Tier 1A) across Web, Android, and MCP", async () => {
    const redisDoc = {
      _id: "r1",
      title: "Consistent Hashing & Distributed Caching",
      description: "Redis architecture deep dive",
      tags: ["redis", "caching"],
      type: "link",
      createdAt: new Date(now - 30 * dayMs),
    };
    vi.mocked(Resource.find).mockReturnValue({ lean: vi.fn().mockResolvedValue([redisDoc]) } as any);
    vi.mocked(InteractionEvent.find).mockReturnValue({ lean: vi.fn().mockResolvedValue([]) } as any);
    vi.mocked(SearchEvent.find).mockReturnValue({
      sort: vi.fn().mockReturnValue({
        limit: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue([
            { query: "how to configure redis caching", createdAt: new Date(now - 1 * dayMs) },
            { query: "redis cluster strategies", createdAt: new Date(now - 2 * dayMs) },
          ]),
        }),
      }),
    } as any);

    const results = await getTieredRecommendations(userId);
    expect(results.some((r) => String(r.resource._id) === "r1" && r.tier === 1)).toBe(true);
  });

  it("surfaces stalled in_progress missions untouched for >= 7 days (Tier 1B)", async () => {
    const stalledMission = {
      _id: "m1",
      title: "Build Knowhere Android Passkeys",
      intentType: "mission",
      actionStatus: "in_progress",
      type: "note",
      lastViewedAt: new Date(now - 10 * dayMs),
      createdAt: new Date(now - 20 * dayMs),
    };
    vi.mocked(Resource.find).mockReturnValue({ lean: vi.fn().mockResolvedValue([stalledMission]) } as any);
    vi.mocked(InteractionEvent.find).mockReturnValue({ lean: vi.fn().mockResolvedValue([]) } as any);
    vi.mocked(SearchEvent.find).mockReturnValue({
      sort: vi.fn().mockReturnValue({ limit: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([]) }) }),
    } as any);

    const results = await getTieredRecommendations(userId);
    expect(results).toHaveLength(1);
    expect(results[0].tier).toBe(1);
    expect(results[0].reason).toContain("Active mission");
  });

  it("resurrects old ideas (>11 months) overlapping recent tags (Tier 2)", async () => {
    const oldIdea = {
      _id: "i1",
      title: "AI Study Companion",
      intentType: "idea",
      tags: ["ai", "dsa"],
      type: "note",
      createdAt: new Date(now - 360 * dayMs),
    };
    const recentSave = {
      _id: "r2",
      title: "DSA Graph Notes",
      intentType: "knowledge",
      tags: ["dsa"],
      type: "note",
      createdAt: new Date(now - 2 * dayMs),
    };
    vi.mocked(Resource.find).mockReturnValue({ lean: vi.fn().mockResolvedValue([oldIdea, recentSave]) } as any);
    vi.mocked(InteractionEvent.find).mockReturnValue({ lean: vi.fn().mockResolvedValue([]) } as any);
    vi.mocked(SearchEvent.find).mockReturnValue({
      sort: vi.fn().mockReturnValue({ limit: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([]) }) }),
    } as any);

    const results = await getTieredRecommendations(userId);
    expect(results.some((r) => String(r.resource._id) === "i1" && r.tier === 2)).toBe(true);
  });

  it("surfaces unread resources older than 90 days (Tier 2 inactivity recovery)", async () => {
    const dormant = {
      _id: "d1",
      title: "System Design Primer",
      intentType: "knowledge",
      tags: ["architecture"],
      type: "link",
      createdAt: new Date(now - 100 * dayMs),
    };
    vi.mocked(Resource.find).mockReturnValue({ lean: vi.fn().mockResolvedValue([dormant]) } as any);
    vi.mocked(InteractionEvent.find).mockReturnValue({ lean: vi.fn().mockResolvedValue([]) } as any);
    vi.mocked(SearchEvent.find).mockReturnValue({
      sort: vi.fn().mockReturnValue({ limit: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([]) }) }),
    } as any);

    const results = await getTieredRecommendations(userId);
    expect(results.some((r) => String(r.resource._id) === "d1" && r.reason.includes("never opened"))).toBe(true);
  });

  it("uses Semantic Search Intelligence to surface conceptually related saves without keyword overlap", async () => {
    const k8sDoc: any = {
      _id: "k1",
      title: "Kubernetes Pods & Services Explained",
      intentType: "knowledge",
      tags: ["kubernetes"],
      type: "link",
      createdAt: new Date(now - 40 * dayMs),
    };
    const weakDoc: any = {
      _id: "w1",
      title: "Pasta Recipe",
      intentType: "knowledge",
      tags: ["cooking"],
      type: "note",
      createdAt: new Date(now - 40 * dayMs),
    };

    vi.mocked(Resource.find).mockReturnValue({ lean: vi.fn().mockResolvedValue([k8sDoc, weakDoc]) } as any);
    vi.mocked(InteractionEvent.find).mockReturnValue({ lean: vi.fn().mockResolvedValue([]) } as any);
    vi.mocked(SearchEvent.find).mockReturnValue({
      sort: vi.fn().mockReturnValue({
        limit: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue([
            { query: "container orchestration", createdAt: new Date(now - 1 * dayMs) },
          ]),
        }),
      }),
    } as any);

    vi.mocked(searchModule.semanticSearch).mockResolvedValue([
      { resource: k8sDoc, score: 0.84, semanticScore: 0.84, matchType: "semantic" },
      { resource: weakDoc, score: 0.75, semanticScore: 0.75, matchType: "semantic" },
    ]);

    const results = await getTieredRecommendations(userId);
    const k8sPick = results.find((r) => String(r.resource._id) === "k1");
    expect(k8sPick).toBeDefined();
    expect(k8sPick?.tier).toBe(1);
    expect(k8sPick?.reason).toContain('Conceptually related to your recent search: "container orchestration"');
    expect(results.some((r) => String(r.resource._id) === "w1")).toBe(false);
  });

  it("surfaces Tier 3 knowledge decay for opened-once old items without application", async () => {
    const decayed = {
      _id: "kd1",
      title: "Old Paper",
      type: "pdf",
      createdAt: new Date(now - 200 * dayMs),
    };
    vi.mocked(Resource.find).mockReturnValue({ lean: vi.fn().mockResolvedValue([decayed]) } as any);
    vi.mocked(InteractionEvent.find).mockReturnValue({
      lean: vi.fn().mockResolvedValue([
        { resourceId: "kd1", type: "open" },
      ]),
    } as any);
    vi.mocked(SearchEvent.find).mockReturnValue({
      sort: vi.fn().mockReturnValue({ limit: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([]) }) }),
    } as any);

    const results = await getTieredRecommendations(userId);
    const hit = results.find((r) => String(r.resource._id) === "kd1" && r.tier === 3);
    expect(hit).toBeDefined();
    expect(hit?.reason).toContain("Knowledge is decaying");
  });

  it("getDailyFallbackNotification handles cold start (<5 resources) and fatigued suppression", async () => {
    const coldDocs = [
      { _id: "c1", title: "Saved 1", type: "link", createdAt: new Date(now - 3 * dayMs) },
      { _id: "c2", title: "Saved 2", type: "note", createdAt: new Date(now - 10 * dayMs) },
    ];
    vi.mocked(Resource.find).mockReturnValue({ lean: vi.fn().mockResolvedValue(coldDocs) } as any);
    vi.mocked(NotificationLedger.find).mockReturnValue({
      lean: vi.fn().mockResolvedValue([{ resourceId: "c1", createdAt: new Date(now - dayMs) }]),
    } as any);

    const coldPick = await getDailyFallbackNotification(userId);
    expect(coldPick?.selectionReason).toBe("cold_start");
    expect(String(coldPick?.resource._id)).toBe("c2");

    // 5+ resources with >= 7 unclicked recent impressions -> fatigued -> null
    const manyDocs = Array.from({ length: 5 }, (_, i) => ({
      _id: `r${i}`,
      title: `Doc ${i}`,
      type: "link",
      createdAt: new Date(now - 100 * dayMs),
    }));
    const fatiguedLedger = Array.from({ length: 8 }, (_, i) => ({
      resourceId: `r${i % 5}`,
      createdAt: new Date(now - 2 * dayMs),
      clicked: false,
    }));
    vi.mocked(Resource.find).mockReturnValue({ lean: vi.fn().mockResolvedValue(manyDocs) } as any);
    vi.mocked(NotificationLedger.find).mockReturnValue({ lean: vi.fn().mockResolvedValue(fatiguedLedger) } as any);

    expect(await getDailyFallbackNotification(userId)).toBeNull();
  });

  it("getDailyFallbackNotification selects from weighted tiers and falls back to unread/scored picks", async () => {
    const manyDocs = Array.from({ length: 6 }, (_, i) => ({
      _id: `r${i}`,
      title: `Distributed Systems ${i}`,
      type: "link",
      tags: [`tag${i}`],
      createdAt: new Date(now - 100 * dayMs),
    }));
    vi.mocked(Resource.find).mockReturnValue({ lean: vi.fn().mockResolvedValue(manyDocs) } as any);
    vi.mocked(NotificationLedger.find).mockReturnValue({ lean: vi.fn().mockResolvedValue([]) } as any);
    vi.mocked(InteractionEvent.find).mockReturnValue({ lean: vi.fn().mockResolvedValue([]) } as any);
    vi.mocked(SearchEvent.find)
      .mockReturnValueOnce({
        sort: vi.fn().mockReturnValue({ limit: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([]) }) }),
      } as any)
      .mockReturnValueOnce({ lean: vi.fn().mockResolvedValue([]) } as any);

    const pick = await getDailyFallbackNotification(userId);
    expect(pick).not.toBeNull();
    expect(pick?.engagementLevel).toBeDefined();
  });

  it("getActiveMissions, getBrokenPromises, getOpportunities, and getWeeklyRecap return expected slices", async () => {
    vi.mocked(Resource.find).mockReturnValueOnce({
      sort: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([{ _id: "m1" }]) }),
    } as any);
    expect(await getActiveMissions(userId)).toHaveLength(1);

    vi.mocked(Resource.find).mockReturnValueOnce({
      sort: vi.fn().mockReturnValue({ limit: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([{ _id: "bp1" }]) }) }),
    } as any);
    expect(await getBrokenPromises(userId)).toHaveLength(1);

    vi.mocked(Resource.find).mockReturnValueOnce({
      sort: vi.fn().mockReturnValue({ limit: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([{ _id: "op1" }]) }) }),
    } as any);
    expect(await getOpportunities(userId)).toHaveLength(1);

    vi.mocked(Resource.find).mockReturnValueOnce({
      lean: vi.fn().mockResolvedValue([
        { _id: "1", createdAt: new Date(now - dayMs), lastStatusChangeAt: new Date(now - dayMs), actionStatus: "in_progress", tags: ["dsa"] },
        { _id: "2", createdAt: new Date(now - dayMs), lastStatusChangeAt: new Date(now - dayMs), actionStatus: "completed", tags: ["dsa", "ai"] },
        { _id: "3", createdAt: new Date(now - 20 * dayMs), lastStatusChangeAt: new Date(now - dayMs), actionStatus: "dormant", tags: ["old"] },
      ]),
    } as any);
    const recap = await getWeeklyRecap(userId);
    expect(recap.newSavesThisWeek).toBe(2);
    expect(recap.projectsStarted).toBe(1);
    expect(recap.projectsCompleted).toBe(1);
    expect(recap.itemsGoneDormant).toBe(1);
    expect(recap.topTagsThisWeek[0]).toBe("dsa");
  });

  it("handles spaced repetition, hibernation/cooldown escape hatch, unread fallback, and scoredFallbackPick", async () => {
    const clickedAt = new Date(now - 2 * dayMs);
    const docs = Array.from({ length: 5 }, (_, i) => ({
      _id: `sr${i}`,
      title: `SR Resource ${i}`,
      type: "link",
      tags: ["systems"],
      favorite: i === 0,
      viewCount: i,
      intentType: "mission",
      actionStatus: "in_progress",
      milestones: [{ text: "m", completed: false }],
      lastViewedAt: new Date(now - 10 * dayMs),
      createdAt: new Date(now - 100 * dayMs),
    }));

    // Scenario A: spaced repetition due (clicked 2d ago, interval=1d, follow-up open exists)
    vi.mocked(Resource.find).mockReturnValue({ lean: vi.fn().mockResolvedValue(docs) } as any);
    vi.mocked(NotificationLedger.find).mockReturnValue({
      lean: vi.fn().mockResolvedValue([
        { resourceId: "sr0", clicked: true, clickedAt, createdAt: clickedAt },
      ]),
    } as any);
    vi.mocked(InteractionEvent.find)
      .mockReturnValueOnce({ lean: vi.fn().mockResolvedValue([]) } as any)
      .mockReturnValueOnce({
        lean: vi.fn().mockResolvedValue([{ resourceId: "sr0", type: "open", createdAt: new Date(clickedAt.getTime() + 1000) }]),
      } as any);
    vi.mocked(SearchEvent.find)
      .mockReturnValueOnce({
        sort: vi.fn().mockReturnValue({ limit: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([]) }) }),
      } as any)
      .mockReturnValueOnce({ lean: vi.fn().mockResolvedValue([]) } as any);

    const srPick = await getDailyFallbackNotification(userId);
    expect(srPick).not.toBeNull();

    // Scenario B: no tiered recs (all recently created), all opened -> triggers scoredFallbackPick
    const recentOpenedDocs = Array.from({ length: 5 }, (_, i) => ({
      _id: `ro${i}`,
      title: `Recent Opened ${i}`,
      type: "note",
      favorite: true,
      viewCount: 2,
      intentType: "mission",
      actionStatus: "in_progress",
      milestones: [{ text: "a", completed: true }, { text: "b", completed: false }],
      lastViewedAt: new Date(now - 1000),
      createdAt: new Date(now - 2 * dayMs),
    }));
    vi.mocked(Resource.find).mockReturnValue({ lean: vi.fn().mockResolvedValue(recentOpenedDocs) } as any);
    vi.mocked(NotificationLedger.find).mockReturnValue({ lean: vi.fn().mockResolvedValue([]) } as any);
    vi.mocked(InteractionEvent.find)
      .mockReturnValueOnce({ lean: vi.fn().mockResolvedValue([]) } as any)
      .mockReturnValueOnce({
        lean: vi.fn().mockResolvedValue(recentOpenedDocs.map((d) => ({ resourceId: d._id, type: "open" }))),
      } as any);
    vi.mocked(SearchEvent.find)
      .mockReturnValueOnce({
        sort: vi.fn().mockReturnValue({ limit: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([]) }) }),
      } as any)
      .mockReturnValueOnce({ lean: vi.fn().mockResolvedValue([]) } as any);

    const scoredPick = await getDailyFallbackNotification(userId);
    expect(scoredPick?.selectionReason).toBe("scored_fallback");

    // Scenario C: unread_random + criticalQueries >= 6 + dismissedAt ledger
    vi.mocked(Resource.find).mockReturnValue({ lean: vi.fn().mockResolvedValue(recentOpenedDocs) } as any);
    vi.mocked(NotificationLedger.find).mockReturnValue({
      lean: vi.fn().mockResolvedValue([
        { resourceId: "ro0", createdAt: new Date(now - dayMs), dismissedAt: new Date(now - dayMs) },
      ]),
    } as any);
    vi.mocked(InteractionEvent.find)
      .mockReturnValueOnce({ lean: vi.fn().mockResolvedValue([]) } as any)
      .mockReturnValueOnce({ lean: vi.fn().mockResolvedValue([]) } as any);
    const sixSearches = Array.from({ length: 6 }, () => ({ query: "recent", createdAt: new Date(now - dayMs) }));
    vi.mocked(SearchEvent.find)
      .mockReturnValueOnce({
        sort: vi.fn().mockReturnValue({ limit: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([]) }) }),
      } as any)
      .mockReturnValueOnce({ lean: vi.fn().mockResolvedValue(sixSearches) } as any);

    const unreadPick = await getDailyFallbackNotification(userId);
    expect(unreadPick?.selectionReason).toBe("unread_random");
  });
});
