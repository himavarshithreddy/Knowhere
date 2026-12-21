import { describe, it, expect, vi, beforeEach } from "vitest";
import { extractSearchTerms, keywordSearch, semanticSearch, hybridSearch } from "./search.js";
import { contextualRecall, rerankAndFilterResults } from "./recall.js";
import { Resource } from "../models/index.js";
import * as embeddingModule from "./embedding.js";

vi.mock("./embedding.js", () => ({
  generateEmbedding: vi.fn(),
  generateResourceEmbedding: vi.fn(),
}));

vi.mock("../models/index.js", () => ({
  Resource: {
    find: vi.fn(),
    aggregate: vi.fn(),
  },
}));

describe("Retrieval Reliability & Regression Audit Suite", () => {
  const uid = "user_audit_1";

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("Token & Punctuation Normalization", () => {
    it("strips question marks, commas, and parens from natural queries", () => {
      expect(extractSearchTerms("What did I save about DSA?")).toEqual(["DSA"]);
      expect(extractSearchTerms("Find me good (DP), graphs & trees!")).toEqual(["DP", "graphs", "trees"]);
    });

    it("preserves technical tokens like Node.js, C++, and system-design", () => {
      expect(extractSearchTerms("Node.js, C++ and system-design?")).toEqual(["Node.js", "C++", "system-design"]);
    });

    it("isolates core topic when query has conversational filler words", () => {
      expect(extractSearchTerms("Find me good DSA resources saved in Knowhere")).toEqual(["DSA"]);
    });
  });

  describe("Atlas $vectorSearch Compatibility & Isolation", () => {
    it("filters only by userId in $vectorSearch and enforces locked/deletedAt/archived on hydration", async () => {
      vi.mocked(embeddingModule.generateEmbedding).mockResolvedValue([0.1, 0.2, 0.3]);
      vi.mocked(Resource.aggregate).mockResolvedValue([{ _id: "r1", score: 0.88 }]);
      vi.mocked(Resource.find).mockResolvedValue([
        { _id: { equals: (id: string) => id === "r1" }, title: "Unlocked Note" } as any,
      ]);

      const hits = await semanticSearch(uid, "test", { type: "note" });

      const aggPipeline = (vi.mocked(Resource.aggregate).mock.calls as any[][])[0][0] as any[];
      expect(aggPipeline[0].$vectorSearch.filter).toEqual({ userId: uid });
      expect(aggPipeline[0].$vectorSearch.filter.locked).toBeUndefined();

      const hydrateFilter = (vi.mocked(Resource.find).mock.calls as any[][])[0][0] as any;
      expect(hydrateFilter.userId).toBe(uid);
      expect(hydrateFilter.deletedAt).toBeNull();
      expect(hydrateFilter.archived).toBe(false);
      expect(hydrateFilter.locked).toEqual({ $ne: true });
      expect(hydrateFilter.type).toBe("note");
      expect(hits).toHaveLength(1);
    });
  });

  describe("Partial Failure & Timeout Resilience", () => {
    it("preserves keyword results when semanticSearch throws unexpectedly", async () => {
      vi.mocked(embeddingModule.generateEmbedding).mockRejectedValue(new Error("OpenRouter 504 timeout"));
      const dsaDoc = { _id: { toString: () => "d1" }, title: "Striver A2Z DSA Course", tags: ["dsa"] };
      vi.mocked(Resource.find).mockReturnValue({
        sort: vi.fn().mockReturnValue({ limit: vi.fn().mockResolvedValue([dsaDoc]) }),
      } as any);

      const hits = await hybridSearch(uid, "Find me good DSA resources");
      expect(hits).toHaveLength(1);
      expect(hits[0].resource.title).toBe("Striver A2Z DSA Course");
      expect(hits[0].matchType).toBe("keyword");
    });

    it("preserves semantic results when keywordSearch throws unexpectedly", async () => {
      vi.mocked(embeddingModule.generateEmbedding).mockResolvedValue([0.5, 0.5]);
      vi.mocked(Resource.aggregate).mockResolvedValue([{ _id: "s1", score: 0.81 }]);
      const semDoc = { _id: { toString: () => "s1", equals: (id: string) => id === "s1" }, title: "Kubernetes Pods" };

      vi.mocked(Resource.find).mockImplementation(((filter: any) => {
        if (filter._id && filter._id.$in) {
          return Promise.resolve([semDoc]) as any;
        }
        throw new Error("Transient regex timeout");
      }) as any);

      const hits = await hybridSearch(uid, "container orchestration");
      expect(hits).toHaveLength(1);
      expect(hits[0].resource.title).toBe("Kubernetes Pods");
      expect(hits[0].matchType).toBe("semantic");
    });
  });

  describe("Keyword Candidate Pool & Title Weighting", () => {
    it("queries sorted larger candidate pool and ranks title/tag matches above body-only matches", async () => {
      const bodyOnly = { _id: { toString: () => "b1" }, title: "Random Note", description: "mentions caching once" };
      const titleMatch = { _id: { toString: () => "t1" }, title: "Distributed Caching & Redis", tags: ["caching"] };

      const limitMock = vi.fn().mockResolvedValue([bodyOnly, titleMatch]);
      const sortMock = vi.fn().mockReturnValue({ limit: limitMock });
      vi.mocked(Resource.find).mockReturnValue({ sort: sortMock } as any);

      const hits = await keywordSearch(uid, "caching", { limit: 5 });
      expect(sortMock).toHaveBeenCalledWith({ createdAt: -1 });
      expect(limitMock).toHaveBeenCalledWith(80);
      expect(hits[0].resource.title).toBe("Distributed Caching & Redis");
    });
  });

  describe("Contextual Recall Guardrails & Note Snippets", () => {
    it("includes noteSnippet for note resources and preserves high-confidence hybrid anchors", async () => {
      const hybridAnchor: any = {
        resource: {
          _id: { toString: () => "n1" },
          title: "DDIA Chapter 5-7",
          type: "note",
          noteBody: "Leaderless replication, quorums, and read-your-writes consistency.",
          tags: ["ddia"],
        },
        score: 0.032,
        semanticScore: 0.81,
        keywordScore: 1.0,
        matchType: "hybrid",
      };

      const createMock = vi.fn().mockResolvedValue({
        choices: [{ message: { content: JSON.stringify({ relevantIds: [] }) } }],
      });
      const mockClient = { chat: { completions: { create: createMock } } } as any;

      const res = await rerankAndFilterResults("leaderless replication", [hybridAnchor], 10, mockClient);
      const sentPrompt = createMock.mock.calls[0][0].messages[0].content as string;
      expect(sentPrompt).toContain("noteSnippet");
      expect(sentPrompt).toContain("Leaderless replication");
      // High-confidence hybrid anchor is preserved even if LLM returned []
      expect(res).toHaveLength(1);
      expect(res[0].resource.title).toBe("DDIA Chapter 5-7");
    });

    it("falls back cleanly to blank result for blank or whitespace queries", async () => {
      const res = await contextualRecall(uid, "   \n\t ");
      expect(res).toEqual([]);
    });
  });
});
