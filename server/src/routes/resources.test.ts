import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";

const {
  resFindMock,
  resCreateMock,
  resFindOneMock,
  resFindByIdMock,
  resUpdateOneMock,
  resDeleteManyMock,
  userUpdateOneMock,
  interactionCreateMock,
  classifyMock,
  embedMock,
  saveUploadedFileMock,
  deleteStoredFileMock,
  enqueueTranscriptionMock,
  isTranscribableUrlMock,
} = vi.hoisted(() => ({
  resFindMock: vi.fn(),
  resCreateMock: vi.fn(),
  resFindOneMock: vi.fn(),
  resFindByIdMock: vi.fn(),
  resUpdateOneMock: vi.fn(),
  resDeleteManyMock: vi.fn(),
  userUpdateOneMock: vi.fn(),
  interactionCreateMock: vi.fn(),
  classifyMock: vi.fn(),
  embedMock: vi.fn(),
  saveUploadedFileMock: vi.fn(),
  deleteStoredFileMock: vi.fn(),
  enqueueTranscriptionMock: vi.fn(),
  isTranscribableUrlMock: vi.fn(),
}));

vi.mock("../middleware/auth.js", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.auth = { uid: "u-res" };
    next();
  },
}));
vi.mock("../models/index.js", () => ({
  Resource: {
    find: resFindMock,
    create: resCreateMock,
    findOne: resFindOneMock,
    findById: resFindByIdMock,
    updateOne: resUpdateOneMock,
    deleteMany: resDeleteManyMock,
  },
  User: { updateOne: userUpdateOneMock },
  InteractionEvent: { create: interactionCreateMock },
}));
vi.mock("../services/classifier.js", () => ({ classifyResource: classifyMock }));
vi.mock("../services/embedding.js", () => ({ generateResourceEmbedding: embedMock }));
vi.mock("../services/storage.js", () => ({
  saveUploadedFile: saveUploadedFileMock,
  deleteStoredFile: deleteStoredFileMock,
}));
vi.mock("../services/transcription.js", () => ({
  enqueueResourceTranscription: enqueueTranscriptionMock,
  isTranscribableUrl: isTranscribableUrlMock,
}));

import { resourcesRouter } from "./resources.js";

const mkDoc = (over: any = {}) => ({
  _id: { toString: () => "res-1" },
  ownerId: "u-res",
  userId: "u-res",
  type: "link",
  title: "Item",
  description: "",
  categoryId: "general",
  url: "https://example.com",
  favorite: false,
  archived: false,
  locked: false,
  intentType: "unclassified",
  actionStatus: "saved",
  viewCount: 0,
  tags: [],
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-01T00:00:00Z"),
  save: vi.fn().mockResolvedValue(undefined),
  deleteOne: vi.fn().mockResolvedValue(undefined),
  ...over,
});

describe("resources route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    interactionCreateMock.mockResolvedValue({});
    userUpdateOneMock.mockResolvedValue({});
    resUpdateOneMock.mockResolvedValue({});
    classifyMock.mockResolvedValue({ intentType: "knowledge", tags: ["dsa"], aiDescription: "Summary" });
    embedMock.mockResolvedValue([0.1, 0.2]);
    deleteStoredFileMock.mockResolvedValue(undefined);
    isTranscribableUrlMock.mockReturnValue(false);
  });

  const makeApp = () => {
    const app = express();
    app.use(express.json());
    app.use("/api/resources", resourcesRouter);
    return app;
  };

  it("GET / filters by intentType and actionStatus", async () => {
    const sortMock = vi.fn().mockResolvedValue([mkDoc()]);
    resFindMock.mockReturnValueOnce({ sort: sortMock });

    const res = await request(makeApp()).get("/api/resources?intentType=mission&actionStatus=in_progress");
    expect(res.status).toBe(200);
    expect(resFindMock).toHaveBeenCalledWith({
      userId: "u-res",
      intentType: "mission",
      actionStatus: "in_progress",
    });
    expect(res.body).toHaveLength(1);
  });

  it("POST / validates required fields and creates link/note resources with background enrichment", async () => {
    const app = makeApp();
    expect((await request(app).post("/api/resources").send({ type: "link" })).status).toBe(400);
    expect((await request(app).post("/api/resources").send({ type: "link", categoryId: "general" })).status).toBe(400);
    expect((await request(app).post("/api/resources").send({ type: "note", categoryId: "general" })).status).toBe(400);

    const created = mkDoc({ url: "https://youtube.com/watch?v=1" });
    resCreateMock.mockResolvedValueOnce(created);
    resFindByIdMock.mockResolvedValueOnce(created);
    isTranscribableUrlMock.mockReturnValueOnce(true);

    const res = await request(app).post("/api/resources").send({
      type: "link",
      title: "YT Video",
      categoryId: "general",
      url: "https://youtube.com/watch?v=1",
      remindAt: "2026-06-01T10:00:00.000Z",
    });
    expect(res.status).toBe(201);
    expect(userUpdateOneMock).toHaveBeenCalled();

    // Flush microtasks for async classification/embedding/transcription
    await new Promise((r) => setTimeout(r, 15));
    expect(classifyMock).toHaveBeenCalled();
    expect(enqueueTranscriptionMock).toHaveBeenCalledWith("res-1");
  });

  it("POST /:id/upload handles 404, missing file, invalid mime, and valid upload", async () => {
    const app = makeApp();
    resFindOneMock.mockResolvedValueOnce(null);
    expect((await request(app).post("/api/resources/r1/upload").attach("file", Buffer.from("x"), { filename: "a.png", contentType: "image/png" })).status).toBe(404);

    resFindOneMock.mockResolvedValueOnce(mkDoc({ type: "file" }));
    expect((await request(app).post("/api/resources/r1/upload")).status).toBe(400);

    // Invalid mime rejected by multer fileFilter -> error middleware returns 400
    const badMime = await request(app)
      .post("/api/resources/r1/upload")
      .attach("file", Buffer.from("exe"), { filename: "evil.exe", contentType: "application/x-msdownload" });
    expect(badMime.status).toBe(400);

    const doc = mkDoc({ type: "file" });
    resFindOneMock.mockResolvedValueOnce(doc);
    saveUploadedFileMock.mockResolvedValueOnce({ storagePath: "users/u-res/res-1/a.png", downloadUrl: "/api/files/a.png" });
    const ok = await request(app)
      .post("/api/resources/r1/upload")
      .attach("file", Buffer.from("pngdata"), { filename: "a.png", contentType: "image/png" });
    expect(ok.status).toBe(200);
    expect(doc.fileName).toBe("a.png");
    expect(doc.save).toHaveBeenCalled();
  });

  it("PATCH /:id updates fields, tracks status/archive/trash interactions, and regenerates embedding", async () => {
    const app = makeApp();
    resFindOneMock.mockResolvedValueOnce(null);
    expect((await request(app).patch("/api/resources/missing").send({ title: "X" })).status).toBe(404);

    const doc = mkDoc();
    resFindOneMock.mockResolvedValueOnce(doc);
    const res = await request(app).patch("/api/resources/res-1").send({
      title: "Updated",
      description: "New desc",
      categoryId: "cat-2",
      url: "https://new.example.com",
      noteBody: "Updated body",
      metadata: { siteName: "NewSite" },
      favorite: true,
      archived: true,
      locked: true,
      intentType: "mission",
      actionStatus: "completed",
      deletedAt: "2026-02-01T00:00:00.000Z",
      targetDate: "2026-03-01T00:00:00.000Z",
      remindAt: "2026-02-15T00:00:00.000Z",
      milestones: [{ id: "m1", text: "Step", completed: false }],
      tags: ["dsa"],
    });
    expect(res.status).toBe(200);

    // Also test in_progress interaction + clearing nullable dates
    const doc2 = mkDoc({ actionStatus: "saved" });
    resFindOneMock.mockResolvedValueOnce(doc2);
    await request(app).patch("/api/resources/res-1").send({
      actionStatus: "in_progress",
      deletedAt: null,
      targetDate: null,
      remindAt: null,
    });
    expect(interactionCreateMock).toHaveBeenCalledWith(expect.objectContaining({ type: "build" }));
    expect(doc.title).toBe("Updated");
    expect(doc.actionStatus).toBe("completed");
    expect(interactionCreateMock).toHaveBeenCalledWith(expect.objectContaining({ type: "complete" }));
    expect(interactionCreateMock).toHaveBeenCalledWith(expect.objectContaining({ type: "archive" }));
    expect(interactionCreateMock).toHaveBeenCalledWith(expect.objectContaining({ type: "trash" }));
  });

  it("POST /:id/view, DELETE /trash/empty, and DELETE /:id work properly", async () => {
    const app = makeApp();
    resFindOneMock.mockResolvedValueOnce(null);
    expect((await request(app).post("/api/resources/missing/view")).status).toBe(404);

    const doc = mkDoc({ viewCount: 2 });
    resFindOneMock.mockResolvedValueOnce(doc);
    const viewRes = await request(app).post("/api/resources/res-1/view").send({ type: "rediscover_click" });
    expect(viewRes.status).toBe(200);
    expect(doc.viewCount).toBe(3);

    resFindMock.mockResolvedValueOnce([{ storagePath: "users/u-res/a.png" }, { storagePath: null }]);
    resDeleteManyMock.mockResolvedValueOnce({});
    const emptyRes = await request(app).delete("/api/resources/trash/empty");
    expect(emptyRes.status).toBe(200);
    expect(deleteStoredFileMock).toHaveBeenCalledWith("users/u-res/a.png");

    resFindOneMock.mockResolvedValueOnce(null);
    expect((await request(app).delete("/api/resources/missing")).status).toBe(404);

    const delDoc = mkDoc({ storagePath: "users/u-res/b.pdf" });
    resFindOneMock.mockResolvedValueOnce(delDoc);
    const delRes = await request(app).delete("/api/resources/res-1");
    expect(delRes.status).toBe(200);
    expect(delDoc.deleteOne).toHaveBeenCalled();

    // Additional branches: GET / without query, POST /:id/view without type, POST /:id/upload failure
    resFindMock.mockReturnValueOnce({ sort: vi.fn().mockResolvedValue([]) });
    expect((await request(app).get("/api/resources")).status).toBe(200);

    const viewDoc = mkDoc({ viewCount: 0 });
    resFindOneMock.mockResolvedValueOnce(viewDoc);
    expect((await request(app).post("/api/resources/res-1/view").send({})).status).toBe(200);

    resFindOneMock.mockResolvedValueOnce(mkDoc({ type: "file" }));
    saveUploadedFileMock.mockRejectedValueOnce(new Error("Storage offline"));
    const failUp = await request(app)
      .post("/api/resources/r1/upload")
      .attach("file", Buffer.from("png"), { filename: "a.png", contentType: "image/png" });
    expect(failUp.status).toBe(400);
  });
});
