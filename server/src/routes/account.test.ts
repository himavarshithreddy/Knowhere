import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";

const {
  userFindOneMock,
  userDeleteOneMock,
  resDeleteManyMock,
  catDeleteManyMock,
  interDeleteManyMock,
  ledgerDeleteManyMock,
  authCodeDeleteManyMock,
  refreshDeleteManyMock,
  deleteUserFilesMock,
  deleteInstagramDataMock,
  fbDeleteUserMock,
  clearAuthCookieMock,
} = vi.hoisted(() => ({
  userFindOneMock: vi.fn(),
  userDeleteOneMock: vi.fn(),
  resDeleteManyMock: vi.fn(),
  catDeleteManyMock: vi.fn(),
  interDeleteManyMock: vi.fn(),
  ledgerDeleteManyMock: vi.fn(),
  authCodeDeleteManyMock: vi.fn(),
  refreshDeleteManyMock: vi.fn(),
  deleteUserFilesMock: vi.fn(),
  deleteInstagramDataMock: vi.fn(),
  fbDeleteUserMock: vi.fn(),
  clearAuthCookieMock: vi.fn(),
}));

vi.mock("../middleware/auth.js", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.auth = { uid: "u-acc" };
    next();
  },
  clearAuthCookie: clearAuthCookieMock,
}));
vi.mock("../firebase.js", () => ({
  firebaseAuth: () => ({ deleteUser: fbDeleteUserMock }),
}));
vi.mock("../models/index.js", () => ({
  User: { findOne: userFindOneMock, deleteOne: userDeleteOneMock },
  Resource: { deleteMany: resDeleteManyMock },
  Category: { deleteMany: catDeleteManyMock },
  InteractionEvent: { deleteMany: interDeleteManyMock },
}));
vi.mock("../models/EventLog.js", () => ({
  NotificationLedger: { deleteMany: ledgerDeleteManyMock },
}));
vi.mock("../models/OAuth.js", () => ({
  AuthCode: { deleteMany: authCodeDeleteManyMock },
  RefreshToken: { deleteMany: refreshDeleteManyMock },
}));
vi.mock("../services/storage.js", () => ({
  deleteUserFiles: deleteUserFilesMock,
}));
vi.mock("../services/instagramLinking.js", () => ({
  deleteInstagramDataForUser: deleteInstagramDataMock,
}));

import { accountRouter } from "./account.js";

describe("account route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resDeleteManyMock.mockResolvedValue({});
    catDeleteManyMock.mockResolvedValue({});
    interDeleteManyMock.mockResolvedValue({});
    ledgerDeleteManyMock.mockResolvedValue({});
    authCodeDeleteManyMock.mockResolvedValue({});
    refreshDeleteManyMock.mockResolvedValue({});
    userDeleteOneMock.mockResolvedValue({});
    deleteUserFilesMock.mockResolvedValue(undefined);
    deleteInstagramDataMock.mockResolvedValue(undefined);
    fbDeleteUserMock.mockResolvedValue(undefined);
  });

  it("deletes all user collections, files, Firebase user, and clears auth cookie", async () => {
    userFindOneMock.mockResolvedValueOnce({ uid: "u-acc", authProvider: "coords", firebaseUid: "fb-1" });

    const app = express();
    app.use("/api/account", accountRouter);

    const res = await request(app).delete("/api/account");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(resDeleteManyMock).toHaveBeenCalledWith({ userId: "u-acc" });
    expect(fbDeleteUserMock).toHaveBeenCalledWith("fb-1");
    expect(deleteUserFilesMock).toHaveBeenCalledWith("u-acc");
    expect(clearAuthCookieMock).toHaveBeenCalled();
  });

  it("skips Firebase deletion for emailless coords account without firebaseUid", async () => {
    userFindOneMock.mockResolvedValueOnce({ uid: "u-acc", authProvider: "coords", firebaseUid: null });

    const app = express();
    app.use("/api/account", accountRouter);

    const res = await request(app).delete("/api/account");
    expect(res.status).toBe(200);
    expect(fbDeleteUserMock).not.toHaveBeenCalled();
  });
});
