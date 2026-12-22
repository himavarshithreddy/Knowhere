import { describe, it, expect, vi, beforeEach } from "vitest";
import { Readable } from "node:stream";
import express from "express";
import request from "supertest";

const { openStoredFileMock } = vi.hoisted(() => ({
  openStoredFileMock: vi.fn(),
}));

vi.mock("../middleware/auth.js", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.auth = { uid: "u-file" };
    next();
  },
}));
vi.mock("../services/storage.js", () => ({
  openStoredFile: openStoredFileMock,
}));

import { filesRouter } from "./files.js";

describe("files route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const makeApp = () => {
    const app = express();
    app.use("/api/files", filesRouter);
    return app;
  };

  it("forbids accessing another user's storage path", async () => {
    const res = await request(makeApp()).get("/api/files/users/other-user/secret.pdf");
    expect(res.status).toBe(403);
  });

  it("returns 404 when file does not exist or throws", async () => {
    openStoredFileMock.mockReturnValueOnce({
      exists: vi.fn().mockResolvedValue([false]),
    });
    expect((await request(makeApp()).get("/api/files/users/u-file/missing.pdf")).status).toBe(404);

    openStoredFileMock.mockImplementationOnce(() => {
      throw new Error("boom");
    });
    expect((await request(makeApp()).get("/api/files/users/u-file/err.pdf")).status).toBe(404);
  });

  it("streams existing PDF file with inline Content-Disposition and metadata headers", async () => {
    openStoredFileMock.mockReturnValueOnce({
      exists: vi.fn().mockResolvedValue([true]),
      getMetadata: vi.fn().mockResolvedValue([{ contentType: "application/pdf", size: 5 }]),
      createReadStream: () => Readable.from([Buffer.from("hello")]),
    });

    const res = await request(makeApp()).get("/api/files/users/u-file/doc.pdf");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("application/pdf");
    expect(res.headers["content-disposition"]).toBe("inline");
    expect(Buffer.from(res.body).toString()).toBe("hello");
  });
});
