import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";

const {
  verifyIdTokenMock,
  bootstrapGoogleUserMock,
  setAuthCookieMock,
  clearAuthCookieMock,
  userFindOneMock,
} = vi.hoisted(() => ({
  verifyIdTokenMock: vi.fn(),
  bootstrapGoogleUserMock: vi.fn(),
  setAuthCookieMock: vi.fn(),
  clearAuthCookieMock: vi.fn(),
  userFindOneMock: vi.fn(),
}));

vi.mock("../middleware/auth.js", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.auth = { uid: "u-auth" };
    next();
  },
  setAuthCookie: setAuthCookieMock,
  clearAuthCookie: clearAuthCookieMock,
}));
vi.mock("../firebase.js", () => ({
  firebaseAuth: () => ({ verifyIdToken: verifyIdTokenMock }),
}));
vi.mock("../services/users.js", () => ({
  bootstrapGoogleUser: bootstrapGoogleUserMock,
}));
vi.mock("../models/index.js", () => ({
  User: { findOne: userFindOneMock },
}));

import { authRouter } from "./auth.js";

describe("auth route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const makeApp = () => {
    const app = express();
    app.use(express.json());
    app.use("/api/auth", authRouter);
    return app;
  };

  it("POST /session validates idToken, verifies Firebase token, and sets auth cookie", async () => {
    const app = makeApp();
    expect((await request(app).post("/api/auth/session").send({})).status).toBe(400);

    verifyIdTokenMock.mockRejectedValueOnce(new Error("invalid"));
    expect((await request(app).post("/api/auth/session").send({ idToken: "bad" })).status).toBe(401);

    verifyIdTokenMock.mockResolvedValueOnce({ uid: "fb-1" });
    bootstrapGoogleUserMock.mockResolvedValueOnce({ uid: "fb-1" });
    const ok = await request(app).post("/api/auth/session").send({ idToken: "good" });
    expect(ok.status).toBe(200);
    expect(setAuthCookieMock).toHaveBeenCalledWith(expect.anything(), "fb-1");
  });

  it("POST /logout clears auth cookie and GET /me returns user + profile", async () => {
    const app = makeApp();
    const out = await request(app).post("/api/auth/logout");
    expect(out.status).toBe(200);
    expect(clearAuthCookieMock).toHaveBeenCalled();

    userFindOneMock.mockResolvedValueOnce(null);
    expect((await request(app).get("/api/auth/me")).status).toBe(404);

    const d = new Date("2026-01-01T00:00:00Z");
    userFindOneMock.mockResolvedValueOnce({
      uid: "u-auth",
      displayName: "AB-1234",
      email: "a@b.com",
      photoURL: null,
      authProvider: "coords",
      linkedGoogleEmail: null,
      passkeys: [{ credentialId: "c1" }],
      onboardingComplete: true,
      preferences: {},
      createdAt: d,
      updatedAt: d,
    });
    const me = await request(app).get("/api/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.passkeyCount).toBe(1);
  });

  it("POST & DELETE /link-google enforces provider rules, conflict check, linking, and unlinking", async () => {
    const app = makeApp();
    expect((await request(app).post("/api/auth/link-google").send({})).status).toBe(400);

    userFindOneMock.mockResolvedValueOnce({ uid: "u-auth", authProvider: "google" });
    expect((await request(app).post("/api/auth/link-google").send({ idToken: "tok" })).status).toBe(400);

    const save = vi.fn().mockResolvedValue(undefined);
    const coordsUser: any = { uid: "u-auth", authProvider: "coords", email: "", save };
    userFindOneMock.mockResolvedValueOnce(coordsUser).mockResolvedValueOnce({ uid: "other" });
    verifyIdTokenMock.mockResolvedValueOnce({ uid: "fb-dup", email: "dup@test.com" });
    expect((await request(app).post("/api/auth/link-google").send({ idToken: "tok" })).status).toBe(400);

    userFindOneMock.mockResolvedValueOnce(coordsUser).mockResolvedValueOnce(null);
    verifyIdTokenMock.mockResolvedValueOnce({ uid: "fb-ok", email: "Google@Test.com" });
    const linked = await request(app).post("/api/auth/link-google").send({ idToken: "tok" });
    expect(linked.status).toBe(200);
    expect(coordsUser.firebaseUid).toBe("fb-ok");
    expect(coordsUser.email).toBe("google@test.com");

    userFindOneMock.mockResolvedValueOnce({ uid: "u-auth", authProvider: "google" });
    expect((await request(app).delete("/api/auth/link-google")).status).toBe(400);

    userFindOneMock.mockResolvedValueOnce(coordsUser);
    const unlinked = await request(app).delete("/api/auth/link-google");
    expect(unlinked.status).toBe(200);
    expect(coordsUser.firebaseUid).toBeUndefined();
    expect(coordsUser.linkedGoogleEmail).toBeNull();
  });
});
