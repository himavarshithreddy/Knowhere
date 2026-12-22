import { describe, it, expect, vi, beforeEach } from "vitest";

const { findMock, updateOneMock, generateEmbeddingMock, scheduleMock, mockConfig } = vi.hoisted(() => ({
  findMock: vi.fn(),
  updateOneMock: vi.fn(),
  generateEmbeddingMock: vi.fn(),
  scheduleMock: vi.fn(),
  mockConfig: { openRouterKey: "or-key" },
}));

vi.mock("node-cron", () => ({
  default: { schedule: scheduleMock },
}));
vi.mock("../config.js", () => ({ config: mockConfig }));
vi.mock("../models/index.js", () => ({
  Resource: {
    find: findMock,
    updateOne: updateOneMock,
  },
}));
vi.mock("../services/embedding.js", () => ({
  generateResourceEmbedding: generateEmbeddingMock,
}));

import { runEmbeddingBackfillBatch, startEmbeddingBackfillJob } from "./embeddingBackfill.js";

describe("embeddingBackfill job", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockConfig.openRouterKey = "or-key";
  });

  it("skips when openRouterKey is missing", async () => {
    mockConfig.openRouterKey = "";
    expect(await runEmbeddingBackfillBatch(5)).toBe(0);
    startEmbeddingBackfillJob();
    expect(scheduleMock).not.toHaveBeenCalled();
  });

  it("backfills missing embeddings and continues if one resource fails", async () => {
    const limitMock = vi.fn().mockResolvedValue([
      { _id: "r1", title: "One" },
      { _id: "r2", title: "Two" },
      { _id: "r3", title: "Three" },
    ]);
    const sortMock = vi.fn().mockReturnValue({ limit: limitMock });
    findMock.mockReturnValueOnce({ sort: sortMock });

    generateEmbeddingMock
      .mockResolvedValueOnce([0.1, 0.2])
      .mockRejectedValueOnce(new Error("429"))
      .mockResolvedValueOnce([]);
    updateOneMock.mockResolvedValue({});

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const count = await runEmbeddingBackfillBatch(3);
    warnSpy.mockRestore();

    expect(count).toBe(1);
    expect(updateOneMock).toHaveBeenCalledWith({ _id: "r1" }, { $set: { embedding: [0.1, 0.2] } });
  });

  it("schedules startup timeout and 15-minute cron when openRouterKey is set", () => {
    const timeoutSpy = vi.spyOn(globalThis, "setTimeout").mockImplementation(() => 0 as any);
    startEmbeddingBackfillJob();
    expect(timeoutSpy).toHaveBeenCalledWith(expect.any(Function), 15_000);
    expect(scheduleMock).toHaveBeenCalledWith("*/15 * * * *", expect.any(Function));
    timeoutSpy.mockRestore();
  });
});
