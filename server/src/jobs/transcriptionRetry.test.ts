import { describe, it, expect, vi, beforeEach } from "vitest";

const { scheduleMock, findMock, enqueueMock } = vi.hoisted(() => ({
  scheduleMock: vi.fn(),
  findMock: vi.fn(),
  enqueueMock: vi.fn(),
}));

vi.mock("node-cron", () => ({ default: { schedule: scheduleMock } }));
vi.mock("../models/index.js", () => ({ Resource: { find: findMock } }));
vi.mock("../services/transcription.js", () => ({
  enqueueResourceTranscription: enqueueMock,
  MAX_TRANSCRIPTION_ATTEMPTS: 5,
}));

import { startTranscriptionRetryJob } from "./transcriptionRetry.js";

describe("transcriptionRetry job", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("schedules every-10-min retry and enqueues due resources", async () => {
    startTranscriptionRetryJob();
    expect(scheduleMock).toHaveBeenCalledWith("*/10 * * * *", expect.any(Function));

    const cb = scheduleMock.mock.calls[0][1];
    findMock.mockReturnValueOnce({
      sort: vi.fn().mockReturnValue({
        limit: vi.fn().mockReturnValue({
          select: vi.fn().mockResolvedValue([{ _id: { toString: () => "res-9" } }]),
        }),
      }),
    });

    await cb();
    expect(enqueueMock).toHaveBeenCalledWith("res-9");

    findMock.mockImplementationOnce(() => {
      throw new Error("db error");
    });
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    await cb();
    expect(errSpy).toHaveBeenCalled();
    errSpy.mockRestore();
  });
});
