import { describe, it, expect, vi, beforeEach } from "vitest";
import { contextualRecall, rerankAndFilterResults, rewriteQueryForRecall } from "./recall.js";
import * as searchModule from "./search.js";

vi.mock("./search.js", () => ({
  hybridSearch: vi.fn(),
}));

describe("Contextual Recall Service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should return empty array for blank query", async () => {
    const res = await contextualRecall("user1", "   ");
    expect(res).toEqual([]);
    expect(searchModule.hybridSearch).not.toHaveBeenCalled();
  });

  it("should skip LLM rewrite for short queries", async () => {
    const mockClient = { chat: { completions: { create: vi.fn() } } } as any;
    const queries = await rewriteQueryForRecall("redis cache", mockClient);
    expect(queries).toEqual(["redis cache"]);
    expect(mockClient.chat.completions.create).not.toHaveBeenCalled();
  });

  it("should expand longer conversational queries via LLM", async () => {
    const mockClient = {
      chat: {
        completions: {
          create: vi.fn().mockResolvedValue({
            choices: [{ message: { content: JSON.stringify({ queries: ["push notification architecture", "firebase fcm"] }) } }],
          }),
        },
      },
    } as any;

    const queries = await rewriteQueryForRecall("How should I build a notification system for my app?", mockClient);
    expect(queries).toEqual([
      "How should I build a notification system for my app?",
      "push notification architecture",
      "firebase fcm",
    ]);
  });

  it("should filter irrelevant candidates and preserve LLM ranking in rerankAndFilterResults", async () => {
    const candidates: any[] = [
      { resource: { _id: { toString: () => "1" }, title: "Unrelated CSS", type: "link" }, score: 0.03, matchType: "keyword" },
      { resource: { _id: { toString: () => "2" }, title: "FCM Push Architecture", type: "note" }, score: 0.02, matchType: "semantic" },
    ];
    const mockClient = {
      chat: {
        completions: {
          create: vi.fn().mockResolvedValue({
            choices: [{ message: { content: JSON.stringify({ relevantIds: ["2"] }) } }],
          }),
        },
      },
    } as any;

    const filtered = await rerankAndFilterResults("notification system", candidates, 10, mockClient);
    expect(filtered).toHaveLength(1);
    expect(filtered[0].resource._id.toString()).toBe("2");
  });

  it("should gracefully fall back to raw candidates when LLM reranker fails", async () => {
    const candidates: any[] = [
      { resource: { _id: { toString: () => "1" }, title: "Doc 1", type: "link" }, score: 0.03, matchType: "semantic" },
    ];
    const mockClient = {
      chat: {
        completions: {
          create: vi.fn().mockRejectedValue(new Error("timeout")),
        },
      },
    } as any;

    const res = await rerankAndFilterResults("query", candidates, 10, mockClient);
    expect(res).toHaveLength(1);
    expect(res[0].resource.title).toBe("Doc 1");
  });
});
