import { describe, it, expect, vi, beforeEach } from "vitest";
import { getTieredRecommendations } from "./rediscovery.js";
import { Resource, InteractionEvent, SearchEvent } from "../models/index.js";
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
});
