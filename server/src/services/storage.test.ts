import { describe, it, expect, vi, beforeEach } from "vitest";

const { fileSaveMock, fileDeleteMock, getFilesMock } = vi.hoisted(() => ({
  fileSaveMock: vi.fn(),
  fileDeleteMock: vi.fn(),
  getFilesMock: vi.fn(),
}));

vi.mock("../firebase.js", () => ({
  storageBucket: () => ({
    file: (p: string) => ({
      name: p,
      save: fileSaveMock,
      delete: fileDeleteMock,
    }),
    getFiles: getFilesMock,
  }),
}));

import {
  resourceStoragePath,
  resourceDownloadUrl,
  saveUploadedFile,
  deleteStoredFile,
  deleteUserFiles,
  openStoredFile,
} from "./storage.js";

describe("storage service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("builds storage path and normalized download URL", () => {
    expect(resourceStoragePath("u1", "r1", "doc.pdf")).toBe("users/u1/resources/r1/doc.pdf");
    expect(resourceDownloadUrl("users\\u1\\r1\\doc.pdf")).toBe("/api/files/users/u1/r1/doc.pdf");
  });

  it("saves uploaded file with optional contentType", async () => {
    fileSaveMock.mockResolvedValue(undefined);
    const res = await saveUploadedFile("u1", "r1", "notes.txt", Buffer.from("hi"), "text/plain");
    expect(res).toEqual({
      storagePath: "users/u1/resources/r1/notes.txt",
      downloadUrl: "/api/files/users/u1/resources/r1/notes.txt",
    });
    expect(fileSaveMock).toHaveBeenCalledWith(expect.any(Buffer), {
      resumable: false,
      metadata: { contentType: "text/plain" },
    });

    await saveUploadedFile("u1", "r1", "raw.bin", Buffer.from("x"));
    expect(fileSaveMock).toHaveBeenLastCalledWith(expect.any(Buffer), {
      resumable: false,
      metadata: undefined,
    });
  });

  it("deletes stored file only when storagePath is truthy, and deletes all user files", async () => {
    await deleteStoredFile(null);
    expect(fileDeleteMock).not.toHaveBeenCalled();

    await deleteStoredFile("users\\u1\\a.png");
    expect(fileDeleteMock).toHaveBeenCalledWith({ ignoreNotFound: true });

    const del1 = vi.fn().mockResolvedValue(undefined);
    const del2 = vi.fn().mockResolvedValue(undefined);
    getFilesMock.mockResolvedValueOnce([[{ delete: del1 }, { delete: del2 }]]);
    await deleteUserFiles("u1");
    expect(getFilesMock).toHaveBeenCalledWith({ prefix: "users/u1/" });
    expect(del1).toHaveBeenCalledWith({ ignoreNotFound: true });
    expect(del2).toHaveBeenCalledWith({ ignoreNotFound: true });
  });

  it("opens stored file with forward slashes", () => {
    const handle: any = openStoredFile("users\\u1\\file.pdf");
    expect(handle.name).toBe("users/u1/file.pdf");
  });
});
