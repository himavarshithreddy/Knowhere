import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const { findMock } = vi.hoisted(() => ({
  findMock: vi.fn(),
}));

vi.mock("../models/index.js", () => ({
  Resource: { find: findMock },
}));

import { runAgingJob, startAgingJob } from "./aging.js";

describe("aging job", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-01T03:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("transitions saved (>=90d) and stalled in_progress (>=90d) missions to dormant", async () => {
    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;
    const saveOldSaved = vi.fn().mockResolvedValue(undefined);
    const saveRecentSaved = vi.fn().mockResolvedValue(undefined);
    const saveStalled = vi.fn().mockResolvedValue(undefined);
    const saveActive = vi.fn().mockResolvedValue(undefined);

    findMock.mockResolvedValueOnce([
      { actionStatus: "saved", createdAt: new Date(now - 95 * day), save: saveOldSaved },
      { actionStatus: "saved", createdAt: new Date(now - 10 * day), save: saveRecentSaved },
      {
        actionStatus: "in_progress",
        createdAt: new Date(now - 120 * day),
        lastViewedAt: new Date(now - 95 * day),
        save: saveStalled,
      },
      {
        actionStatus: "in_progress",
        createdAt: new Date(now - 45 * day),
        lastViewedAt: null,
        save: saveActive,
      },
    ]);

    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    await runAgingJob();
    logSpy.mockRestore();

    expect(saveOldSaved).toHaveBeenCalledTimes(1);
    expect(saveRecentSaved).not.toHaveBeenCalled();
    expect(saveStalled).toHaveBeenCalledTimes(1);
    expect(saveActive).not.toHaveBeenCalled();
  });

  it("schedules daily 3 AM interval check", () => {
    const setIntervalSpy = vi.spyOn(globalThis, "setInterval");
    startAgingJob();
    expect(setIntervalSpy).toHaveBeenCalledWith(expect.any(Function), 60_000);
    setIntervalSpy.mockRestore();
  });
});
