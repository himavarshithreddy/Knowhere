import { describe, it, expect, vi, beforeEach } from "vitest";

const { scheduleMock, findMock, deleteStoredFileMock } = vi.hoisted(() => ({
  scheduleMock: vi.fn(),
  findMock: vi.fn(),
  deleteStoredFileMock: vi.fn(),
}));

vi.mock("node-cron", () => ({ default: { schedule: scheduleMock } }));
vi.mock("../models/index.js", () => ({ Resource: { find: findMock } }));
vi.mock("../services/storage.js", () => ({ deleteStoredFile: deleteStoredFileMock }));

import { startPurgeTrashJob } from "./purgeTrash.js";

describe("purgeTrash job", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("schedules daily 3 AM purge and deletes expired resources + stored files", async () => {
    startPurgeTrashJob();
    expect(scheduleMock).toHaveBeenCalledWith("0 3 * * *", expect.any(Function));

    const cb = scheduleMock.mock.calls[0][1];
    const delOne = vi.fn().mockResolvedValue(undefined);
    findMock.mockReturnValueOnce({
      limit: vi.fn().mockResolvedValue([{ storagePath: "users/u1/a.pdf", deleteOne: delOne }]),
    });
    deleteStoredFileMock.mockResolvedValue(undefined);

    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    await cb();
    logSpy.mockRestore();

    expect(deleteStoredFileMock).toHaveBeenCalledWith("users/u1/a.pdf");
    expect(delOne).toHaveBeenCalledTimes(1);
  });
});
