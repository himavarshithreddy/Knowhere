import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";

const { extractMetadataMock } = vi.hoisted(() => ({
  extractMetadataMock: vi.fn(),
}));

vi.mock("../middleware/auth.js", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.auth = { uid: "u-meta" };
    next();
  },
}));
vi.mock("../services/metadata.js", () => ({
  extractMetadata: extractMetadataMock,
}));

import { metadataRouter } from "./metadata.js";

describe("metadata route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const makeApp = () => {
    const app = express();
    app.use(express.json());
    app.use("/api/metadata", metadataRouter);
    return app;
  };

  it("validates URL presence, returns extracted metadata, and handles extraction errors", async () => {
    const app = makeApp();
    expect((await request(app).post("/api/metadata/extract").send({})).status).toBe(400);

    extractMetadataMock.mockResolvedValueOnce({ title: "Example", siteName: "Example" });
    const ok = await request(app).post("/api/metadata/extract").send({ url: "https://example.com" });
    expect(ok.status).toBe(200);
    expect(ok.body.title).toBe("Example");

    extractMetadataMock.mockRejectedValueOnce(new Error("Private network URLs are not allowed."));
    const err = await request(app).post("/api/metadata/extract").send({ url: "http://127.0.0.1" });
    expect(err.status).toBe(400);
    expect(err.body.error).toContain("Private network");
  });
});
