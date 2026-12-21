import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";
import { coordsAuthRouter } from "./coordsAuth.js";
import { User } from "../models/index.js";
import { firebaseAuth } from "../firebase.js";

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
});
