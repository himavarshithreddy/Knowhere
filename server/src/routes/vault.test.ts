import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";

const { userFindOneMock, resDeleteManyMock } = vi.hoisted(() => ({
  userFindOneMock: vi.fn(),
  resDeleteManyMock: vi.fn(),
}));

vi.mock("../middleware/auth.js", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.auth = { uid: "u-vault" };
    next();
  },
}));
vi.mock("../models/index.js", () => ({
  User: { findOne: userFindOneMock },
  Resource: { deleteMany: resDeleteManyMock },
}));

import { vaultRouter } from "./vault.js";

describe("vault route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const makeApp = () => {
    const app = express();
    app.use(express.json());
    app.use("/api/vault", vaultRouter);
    return app;
  };

  it("POST /setup validates PIN, checks user and existing PIN, and saves", async () => {
    const app = makeApp();
    expect((await request(app).post("/api/vault/setup").send({ pin: "12" })).status).toBe(400);

    userFindOneMock.mockResolvedValueOnce(null);
    expect((await request(app).post("/api/vault/setup").send({ pin: "1234" })).status).toBe(404);

    userFindOneMock.mockResolvedValueOnce({ vaultPin: "9999" });
    expect((await request(app).post("/api/vault/setup").send({ pin: "1234" })).status).toBe(400);

    const save = vi.fn().mockResolvedValue(undefined);
    const user: any = { vaultPin: undefined, save };
    userFindOneMock.mockResolvedValueOnce(user);
    const res = await request(app).post("/api/vault/setup").send({ pin: "1234" });
    expect(res.status).toBe(200);
    expect(user.vaultPin).toBe("1234");
    expect(save).toHaveBeenCalled();
  });

  it("POST /verify validates PIN and checks match", async () => {
    const app = makeApp();
    expect((await request(app).post("/api/vault/verify").send({})).status).toBe(400);

    userFindOneMock.mockResolvedValueOnce(null);
    expect((await request(app).post("/api/vault/verify").send({ pin: "1234" })).status).toBe(404);

    userFindOneMock.mockResolvedValueOnce({ vaultPin: "1234" });
    expect((await request(app).post("/api/vault/verify").send({ pin: "0000" })).status).toBe(401);

    userFindOneMock.mockResolvedValueOnce({ vaultPin: "1234" });
    expect((await request(app).post("/api/vault/verify").send({ pin: "1234" })).status).toBe(200);
  });

  it("POST /reset clears PIN and deletes locked resources", async () => {
    const app = makeApp();
    userFindOneMock.mockResolvedValueOnce(null);
    expect((await request(app).post("/api/vault/reset")).status).toBe(404);

    const save = vi.fn().mockResolvedValue(undefined);
    const user: any = { vaultPin: "1234", save };
    userFindOneMock.mockResolvedValueOnce(user);
    resDeleteManyMock.mockResolvedValueOnce({});

    const res = await request(app).post("/api/vault/reset");
    expect(res.status).toBe(200);
    expect(user.vaultPin).toBeUndefined();
    expect(resDeleteManyMock).toHaveBeenCalledWith({ userId: "u-vault", locked: true });
  });
});
