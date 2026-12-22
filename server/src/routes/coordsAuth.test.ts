import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";
import { coordsAuthRouter } from "./coordsAuth.js";
import { User } from "../models/index.js";
import { firebaseAuth } from "../firebase.js";
import { findAvailableCoords } from "../services/coordsSuggestions.js";
import * as passkeysService from "../services/passkeys.js";
import * as usersService from "../services/users.js";

vi.mock("../models/index.js", () => ({
  User: {
    findOne: vi.fn(),
  },
}));

vi.mock("../firebase.js", () => ({
  firebaseAuth: vi.fn(),
}));

vi.mock("../middleware/auth.js", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.auth = { uid: "coords_u1" };
    next();
  },
  setAuthCookie: vi.fn(),
}));

vi.mock("../services/coords.js", () => ({
  parseCoords: (v: string) => (/^[A-Z]{2}-\d{4}$/.test(v.trim().toUpperCase()) ? v.trim().toUpperCase() : null),
  coordsLookup: (v: string) => `lookup_${v}`,
  hashCoords: vi.fn().mockResolvedValue("hashed"),
  verifyCoords: vi.fn().mockResolvedValue(true),
}));

vi.mock("../services/coordsSuggestions.js", () => ({
  findAvailableCoords: vi.fn().mockResolvedValue(["AB-1234", "CD-5678"]),
}));

vi.mock("../services/firebaseRecovery.js", () => ({
  ensureFirebaseRecoveryAccount: vi.fn().mockResolvedValue("fb_u1"),
}));

const app = express();
app.use(express.json());
app.use("/api/auth/coords", coordsAuthRouter);

describe("Coords & Passkey Auth Routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects invalid Coords format on passkey/register/options", async () => {
    const res = await request(app)
      .post("/api/auth/coords/passkey/register/options")
      .send({ coords: "BAD" });
    expect(res.status).toBe(400);
  });

  it("rejects invalid email on passkey/register/options", async () => {
    const res = await request(app)
      .post("/api/auth/coords/passkey/register/options")
      .send({ coords: "AB-1234", email: "not-an-email" });
    expect(res.status).toBe(400);
  });

  it("allows passkey/register/options without email when Coords are available", async () => {
    vi.mocked(User.findOne).mockResolvedValue(null);
    const res = await request(app)
      .post("/api/auth/coords/passkey/register/options")
      .send({ coords: "AB-1234" });
    expect(res.status).toBe(200);
    expect(res.body.challengeId).toBeDefined();
    expect(res.body.options.rp.name).toBe("Knowhere");
  });

  it("rejects already-claimed Coords on passkey/register/options", async () => {
    vi.mocked(User.findOne).mockResolvedValue({ uid: "existing" } as any);
    const res = await request(app)
      .post("/api/auth/coords/passkey/register/options")
      .send({ coords: "AB-1234" });
    expect(res.status).toBe(400);
    expect(res.body.error).toContain("already claimed");
  });

  it("blocks legacy /enter with 403 when Coords have passkeys registered", async () => {
    vi.mocked(User.findOne).mockResolvedValue({
      uid: "coords_u1",
      accessCodeHash: "hashed",
      passkeys: [{ credentialId: "pk1" }],
    } as any);
    const res = await request(app)
      .post("/api/auth/coords/enter")
      .send({ coords: "AB-1234" });
    expect(res.status).toBe(403);
    expect(res.body.requiresPasskey).toBe(true);
  });

  it("returns isNewCoords: true on passkey/login/options for unclaimed Coords", async () => {
    vi.mocked(User.findOne).mockResolvedValue(null);
    const res = await request(app)
      .post("/api/auth/coords/passkey/login/options")
      .send({ coords: "XY-9876" });
    expect(res.status).toBe(200);
    expect(res.body.isNewCoords).toBe(true);
  });

  it("returns legacyNoPasskey: true on passkey/login/options for old Coords without passkeys", async () => {
    vi.mocked(User.findOne).mockResolvedValue({
      uid: "coords_old",
      passkeys: [],
    } as any);
    const res = await request(app)
      .post("/api/auth/coords/passkey/login/options")
      .send({ coords: "XY-9876" });
    expect(res.status).toBe(200);
    expect(res.body.legacyNoPasskey).toBe(true);
  });

  it("returns existing Coords and hasPasskeys on /recover/identify", async () => {
    vi.mocked(firebaseAuth).mockReturnValue({
      verifyIdToken: vi.fn().mockResolvedValue({ uid: "fb1", email: "user@example.com" }),
    } as any);
    vi.mocked(User.findOne).mockResolvedValue({
      uid: "coords_u1",
      displayName: "AB-1234",
      firebaseUid: "fb1",
      passkeys: [{ credentialId: "pk1" }],
    } as any);

    const res = await request(app)
      .post("/api/auth/coords/recover/identify")
      .send({ idToken: "valid-token" });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, coords: "AB-1234", hasPasskeys: true });
  });

  it("completes recovery without requiring new Coords and preserves passkeys when revokePasskeys is false", async () => {
    const save = vi.fn().mockResolvedValue({});
    const userDoc: any = {
      uid: "coords_u1",
      displayName: "AB-1234",
      firebaseUid: "fb1",
      passkeys: [{ credentialId: "pk1" }],
      save,
    };
    vi.mocked(firebaseAuth).mockReturnValue({
      verifyIdToken: vi.fn().mockResolvedValue({ uid: "fb1", email: "user@example.com" }),
    } as any);
    vi.mocked(User.findOne).mockResolvedValue(userDoc);

    const res = await request(app)
      .post("/api/auth/coords/recover/complete")
      .send({ idToken: "valid-token", revokePasskeys: false });
    expect(res.status).toBe(200);
    expect(res.body.coords).toBe("AB-1234");
    expect(res.body.passkeysRevoked).toBe(false);
    expect(userDoc.passkeys).toHaveLength(1);
    expect(save).toHaveBeenCalled();
  });

  it("revokes old passkeys on /recover/complete when revokePasskeys is true", async () => {
    const save = vi.fn().mockResolvedValue({});
    const userDoc: any = {
      uid: "coords_u1",
      displayName: "AB-1234",
      firebaseUid: "fb1",
      passkeys: [{ credentialId: "pk1" }, { credentialId: "pk2" }],
      save,
    };
    vi.mocked(firebaseAuth).mockReturnValue({
      verifyIdToken: vi.fn().mockResolvedValue({ uid: "fb1", email: "user@example.com" }),
    } as any);
    vi.mocked(User.findOne).mockResolvedValue(userDoc);

    const res = await request(app)
      .post("/api/auth/coords/recover/complete")
      .send({ idToken: "valid-token", revokePasskeys: true });
    expect(res.status).toBe(200);
    expect(res.body.passkeysRevoked).toBe(true);
    expect(userDoc.passkeys).toEqual([]);
  });

  it("prevents deleting the last passkey on DELETE /passkeys/:credentialId", async () => {
    vi.mocked(User.findOne).mockResolvedValue({
      uid: "coords_u1",
      passkeys: [{ credentialId: "pk1" }],
    } as any);

    const res = await request(app).delete("/api/auth/coords/passkeys/pk1");
    expect(res.status).toBe(400);
    expect(res.body.error).toContain("at least one passkey");
  });

  it("saves recovery email via POST /recovery-email", async () => {
    const save = vi.fn().mockResolvedValue({});
    const userDoc: any = {
      uid: "coords_u1",
      authProvider: "coords",
      email: "",
      save,
    };
    vi.mocked(User.findOne)
      .mockResolvedValueOnce(userDoc)
      .mockResolvedValueOnce(null);

    const res = await request(app)
      .post("/api/auth/coords/recovery-email")
      .send({ email: "NewUser@Example.com" });
    expect(res.status).toBe(200);
    expect(res.body.recoveryEmail).toBe("newuser@example.com");
    expect(userDoc.email).toBe("newuser@example.com");
  });

  it("handles /suggestions, /enter (existing passkey, legacy, new needsEmail), and /recover/prepare + /recover/identify", async () => {
    vi.mocked(findAvailableCoords).mockResolvedValueOnce(["AB-1111", "CD-2222"]);
    expect((await request(app).get("/api/auth/coords/suggestions?count=2")).status).toBe(200);

    vi.mocked(findAvailableCoords).mockResolvedValueOnce(["AB-1111"]);
    expect((await request(app).get("/api/auth/coords/suggestions?count=4")).status).toBe(503);

    expect((await request(app).post("/api/auth/coords/enter").send({ coords: "bad" })).status).toBe(400);

    const { hashCoords } = await import("../services/coords.js");
    const hash = await hashCoords("AB-1234");
    vi.mocked(User.findOne).mockResolvedValueOnce({
      uid: "u1",
      accessCodeHash: hash,
      passkeys: [{ credentialId: "c1" }],
    } as any);
    const pkReq = await request(app).post("/api/auth/coords/enter").send({ coords: "AB-1234" });
    expect(pkReq.status).toBe(403);
    expect(pkReq.body.requiresPasskey).toBe(true);

    vi.mocked(User.findOne).mockResolvedValueOnce({
      uid: "u-leg",
      accessCodeHash: hash,
      passkeys: [],
    } as any);
    const leg = await request(app).post("/api/auth/coords/enter").send({ coords: "AB-1234" });
    expect(leg.status).toBe(200);
    expect(leg.body.needsPasskeySetup).toBe(true);

    vi.mocked(User.findOne).mockResolvedValueOnce(null);
    const needsEmail = await request(app).post("/api/auth/coords/enter").send({ coords: "ZZ-9999" });
    expect(needsEmail.body.needsEmail).toBe(true);

    expect((await request(app).post("/api/auth/coords/recover/prepare").send({ email: "bad" })).status).toBe(400);
    vi.mocked(User.findOne).mockResolvedValueOnce(null);
    expect((await request(app).post("/api/auth/coords/recover/prepare").send({ email: "ok@example.com" })).status).toBe(200);

    vi.mocked(firebaseAuth).mockReturnValue({
      verifyIdToken: vi.fn().mockResolvedValue({ uid: "fb-rec", email: "ok@example.com" }),
    } as any);
    vi.mocked(User.findOne).mockResolvedValueOnce({
      displayName: "AB-1234",
      firebaseUid: "fb-rec",
      passkeys: [{ credentialId: "c1" }],
    } as any);
    const idRes = await request(app).post("/api/auth/coords/recover/identify").send({ idToken: "tok" });
    expect(idRes.status).toBe(200);
    expect(idRes.body.coords).toBe("AB-1234");
    expect(idRes.body.hasPasskeys).toBe(true);
  });

  it("handles passkey register, login, list, add, and delete endpoints", async () => {
    vi.mocked(User.findOne).mockResolvedValueOnce(null).mockResolvedValueOnce(null);

    const regOpt = await request(app).post("/api/auth/coords/passkey/register/options").send({
      coords: "CD-5678",
      email: "me@example.com",
    });
    expect(regOpt.status).toBe(200);
    expect(regOpt.body.challengeId).toBeTruthy();

    const verRegSpy = vi.spyOn(passkeysService, "verifyPasskeyRegistration").mockResolvedValueOnce({
      credentialId: "c-new",
      publicKey: "pk",
      counter: 0,
      transports: [],
      deviceName: "Phone",
      createdAt: new Date(),
    });
    const createCoordsSpy = vi.spyOn(usersService, "createCoordsUser").mockResolvedValueOnce({ uid: "coords_new" } as any);

    const regVer = await request(app).post("/api/auth/coords/passkey/register/verify").send({
      challengeId: regOpt.body.challengeId,
      response: { id: "c-new" },
    });
    verRegSpy.mockRestore();
    createCoordsSpy.mockRestore();
    expect(regVer.status).toBe(201);
    expect(regVer.body.coords).toBe("CD-5678");

    // Login options (new coords, legacy, and passkey challenge)
    vi.mocked(User.findOne).mockResolvedValueOnce(null);
    expect((await request(app).post("/api/auth/coords/passkey/login/options").send({ coords: "EF-1111" })).body.isNewCoords).toBe(true);

    vi.mocked(User.findOne).mockResolvedValueOnce({ passkeys: [] } as any);
    expect((await request(app).post("/api/auth/coords/passkey/login/options").send({ coords: "AB-1234" })).body.legacyNoPasskey).toBe(true);

    vi.mocked(User.findOne).mockResolvedValueOnce({
      uid: "u1",
      passkeys: [{ credentialId: "c1", publicKey: "pk", counter: 1, transports: [], deviceName: "Phone", createdAt: new Date() }],
    } as any);
    const logOpt = await request(app).post("/api/auth/coords/passkey/login/options").send({ coords: "AB-1234" });
    expect(logOpt.status).toBe(200);

    // Login verify
    const loginUser: any = {
      uid: "u1",
      passkeys: [{ credentialId: "c1", counter: 1 }],
      save: vi.fn().mockResolvedValue(undefined),
    };
    vi.mocked(User.findOne).mockResolvedValueOnce(loginUser);
    const verAuthSpy = vi.spyOn(passkeysService, "verifyPasskeyAuthentication").mockResolvedValueOnce(2);

    const logVer = await request(app).post("/api/auth/coords/passkey/login/verify").send({
      challengeId: logOpt.body.challengeId,
      response: { id: "c1" },
    });
    verAuthSpy.mockRestore();
    expect(logVer.status).toBe(200);
    expect(loginUser.passkeys[0].counter).toBe(2);

    // GET /passkeys & DELETE /passkeys/:credentialId guard
    vi.mocked(User.findOne).mockResolvedValueOnce({
      uid: "u1",
      email: "a@b.com",
      passkeys: [{ credentialId: "c1", deviceName: "Phone", createdAt: new Date() }],
    } as any);
    const listRes = await request(app).get("/api/auth/coords/passkeys");
    expect(listRes.status).toBe(200);
    expect(listRes.body.passkeys).toHaveLength(1);

    vi.mocked(User.findOne).mockResolvedValueOnce({ uid: "u1", passkeys: [{ credentialId: "c1" }] } as any);
    expect((await request(app).delete("/api/auth/coords/passkeys/c1")).status).toBe(400);

    const twoKeyUser: any = {
      uid: "u1",
      passkeys: [{ credentialId: "c1" }, { credentialId: "c2" }],
      save: vi.fn().mockResolvedValue(undefined),
    };
    vi.mocked(User.findOne).mockResolvedValueOnce(twoKeyUser);
    expect((await request(app).delete("/api/auth/coords/passkeys/c2")).status).toBe(200);
    expect(twoKeyUser.passkeys).toHaveLength(1);

    // POST /passkey/add/options + /passkey/add/verify
    const addUser: any = {
      uid: "coords_u1",
      authProvider: "coords",
      displayName: "AB-1234",
      passkeys: [{ credentialId: "c1", publicKey: "pk", counter: 0, transports: [], deviceName: "Phone", createdAt: new Date() }],
      save: vi.fn().mockResolvedValue(undefined),
    };
    vi.mocked(User.findOne).mockResolvedValueOnce(addUser);
    const addOpt = await request(app).post("/api/auth/coords/passkey/add/options").send({});
    expect(addOpt.status).toBe(200);
    expect(addOpt.body.challengeId).toBeTruthy();

    vi.mocked(User.findOne).mockResolvedValueOnce(addUser);
    const verAddSpy = vi.spyOn(passkeysService, "verifyPasskeyRegistration").mockResolvedValueOnce({
      credentialId: "c-added",
      publicKey: "pk2",
      counter: 0,
      transports: [],
      deviceName: "Tablet",
      createdAt: new Date(),
    });
    const addVer = await request(app).post("/api/auth/coords/passkey/add/verify").send({
      challengeId: addOpt.body.challengeId,
      deviceName: "Tablet",
      response: { id: "c-added" },
    });
    verAddSpy.mockRestore();
    expect(addVer.status).toBe(200);
    expect(addUser.passkeys).toHaveLength(2);

    // POST /enter new coords with email + idToken
    vi.mocked(User.findOne).mockResolvedValueOnce(null);
    vi.mocked(firebaseAuth).mockReturnValue({
      verifyIdToken: vi.fn().mockResolvedValue({ uid: "fb-new", email: "newc@example.com" }),
      deleteUser: vi.fn().mockResolvedValue(undefined),
    } as any);
    const createSpy = vi.spyOn(usersService, "createCoordsUser").mockResolvedValueOnce({ uid: "coords_created" } as any);
    const enterNew = await request(app).post("/api/auth/coords/enter").send({
      coords: "GH-1234",
      email: "newc@example.com",
      idToken: "fb-tok",
    });
    createSpy.mockRestore();
    expect(enterNew.status).toBe(201);
    expect(enterNew.body.created).toBe(true);

    // Error branches on /enter, /recover/complete, /passkey/add/verify, /recovery-email
    vi.mocked(User.findOne).mockResolvedValueOnce({ uid: "u1", accessCodeHash: "bad" } as any);
    const { verifyCoords } = await import("../services/coords.js");
    vi.mocked(verifyCoords).mockResolvedValueOnce(false);
    expect((await request(app).post("/api/auth/coords/enter").send({ coords: "AB-1234" })).status).toBe(401);

    vi.mocked(User.findOne).mockResolvedValueOnce(null);
    expect((await request(app).post("/api/auth/coords/enter").send({ coords: "AB-1234", email: "bad-email" })).status).toBe(400);
    expect((await request(app).post("/api/auth/coords/recover/complete").send({})).status).toBe(400);
    expect((await request(app).post("/api/auth/coords/recover/complete").send({ idToken: "t", coords: "bad" })).status).toBe(400);

    expect((await request(app).post("/api/auth/coords/passkey/add/verify").send({})).status).toBe(400);
    expect((await request(app).post("/api/auth/coords/passkey/add/verify").send({ challengeId: "expired", response: {} })).status).toBe(400);

    expect((await request(app).post("/api/auth/coords/recovery-email").send({ email: "invalid" })).status).toBe(400);
    vi.mocked(User.findOne).mockResolvedValueOnce({ uid: "coords_u1", authProvider: "google" } as any);
    expect((await request(app).post("/api/auth/coords/recovery-email").send({ email: "a@b.com" })).status).toBe(400);
  });
});
