import { describe, it, expect, vi, beforeEach } from "vitest";

const { createCompletionMock } = vi.hoisted(() => ({
  createCompletionMock: vi.fn(),
}));

vi.mock("../config.js", () => ({
  config: { openRouterKey: "or-key", llmModel: "google/gemini-3.5-flash-lite" },
}));
vi.mock("../utils/ai.js", () => ({
  createChatCompletionWithDynamicTokens: createCompletionMock,
}));

import { classifyResource } from "./classifier.js";

describe("classifier service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("uses LLM classification when available and includes transcript instructions", async () => {
    createCompletionMock.mockResolvedValueOnce({
      choices: [
        {
          message: {
            content: JSON.stringify({
              intentType: "mission",
              tags: ["redis", "distributed systems"],
              aiDescription: "Explains Redis caching patterns.",
            }),
          },
        },
      ],
    });

    const res = await classifyResource(
      "Redis Reel",
      "",
      "https://instagram.com/reel/1",
      { siteName: "Instagram", tags: ["cache"] },
      "In this reel we build a Redis cache."
    );

    expect(res).toEqual({
      intentType: "mission",
      tags: ["redis", "distributed systems"],
      aiDescription: "Explains Redis caching patterns.",
    });
    expect(createCompletionMock).toHaveBeenCalledTimes(1);
  });

  it("falls back to heuristic classification and transcript snippet when LLM fails", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    createCompletionMock.mockRejectedValueOnce(new Error("timeout"));

    const res = await classifyResource(
      "Build a React TypeScript SaaS prototype",
      "Using MongoDB and Docker",
      "https://github.com/user/repo",
      undefined,
      "Full   spoken   transcript   about   deploying   react   apps."
    );
    warnSpy.mockRestore();

    expect(res.intentType).toBe("mission");
    expect(res.tags).toContain("open source");
    expect(res.tags).toContain("react");
    expect(res.aiDescription).toContain("Full spoken transcript");
  });

  it("returns unclassified when no mission keywords match in heuristic fallback", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    createCompletionMock.mockResolvedValueOnce({ choices: [{ message: { content: "" } }] });

    const res = await classifyResource("Random note", "Just a plain bookmark", "not-a-url");
    warnSpy.mockRestore();

    expect(res.intentType).toBe("unclassified");
    expect(res.tags).toEqual([]);
  });
});
