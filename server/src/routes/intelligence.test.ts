import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";
import { pushRouter, signAckToken } from "./push.js";
import { meRouter } from "./me.js";
import { authRouter } from "./auth.js";
import { User } from "../models/index.js";
import { NotificationLedger } from "../models/EventLog.js";
import { firebaseAuth } from "../firebase.js";
import { bootstrapGoogleUser } from "../services/users.js";

vi.mock("../models/index.js", () => ({
  User: {
    findOne: vi.fn(),
  },
}));

vi.mock("../models/EventLog.js", () => ({
  NotificationLedger: {
    findByIdAndUpdate: vi.fn().mockResolvedValue({}),
  },
}));

vi.mock("../firebase.js", () => ({
  firebaseAuth: vi.fn(),
  firebaseMessaging: vi.fn(),
}));

vi.mock("../services/users.js", () => ({
  bootstrapGoogleUser: vi.fn(),
}));

vi.mock("../middleware/auth.js", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.auth = { uid: "coords_u1" };
    next();
  },
  setAuthCookie: vi.fn(),
  clearAuthCookie: vi.fn(),
}));

vi.mock("../utils/serialize.js", () => ({
  userToProfile: (u: any) => ({ uid: u.uid, displayName: u.displayName, email: u.email }),
}));

const app = express();
app.use(express.json());
app.use("/api/push", pushRouter);
app.use("/api/me", meRouter);
app.use("/api/auth", authRouter);

describe("Intelligence, Timezone & Google-Linking Routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("tracks notification openedAt on POST /api/push/ack with action=opened", async () => {
    const token = signAckToken("ledger_123");
    const res = await request(app)
      .post("/api/push/ack")
      .send({ ackToken: token, action: "opened" });

    expect(res.status).toBe(200);
    expect(NotificationLedger.findByIdAndUpdate).toHaveBeenCalledWith(
      "ledger_123",
      expect.objectContaining({ clicked: true, openedAt: expect.any(Date) })
    );
  });

  it("tracks notification dismissedAt without marking clicked on action=dismissed", async () => {
    const token = signAckToken("ledger_456");
    const res = await request(app)
      .post("/api/push/ack")
      .send({ ackToken: token, action: "dismissed" });

    expect(res.status).toBe(200);
    expect(NotificationLedger.findByIdAndUpdate).toHaveBeenCalledWith(
      "ledger_456",
      expect.objectContaining({ dismissedAt: expect.any(Date) })
    );
  });

  it("rejects invalid ackToken with 403", async () => {
    const res = await request(app)
      .post("/api/push/ack")
      .send({ ackToken: "tampered.token" });
    expect(res.status).toBe(403);
  });

  it("validates and saves valid IANA timezone on PATCH /api/me", async () => {
    const save = vi.fn().mockResolvedValue({});
    const userDoc: any = { uid: "coords_u1", displayName: "AB-1234", email: "", timezone: "UTC", save };
    vi.mocked(User.findOne).mockResolvedValue(userDoc);

    const res = await request(app)
      .patch("/api/me")
      .send({ timezone: "Asia/Kolkata" });

    expect(res.status).toBe(200);
    expect(userDoc.timezone).toBe("Asia/Kolkata");
    expect(save).toHaveBeenCalled();
  });

  it("ignores invalid timezone without failing PATCH /api/me", async () => {
    const save = vi.fn().mockResolvedValue({});
    const userDoc: any = { uid: "coords_u1", displayName: "AB-1234", email: "", timezone: "UTC", save };
    vi.mocked(User.findOne).mockResolvedValue(userDoc);

    const res = await request(app)
      .patch("/api/me")
      .send({ timezone: "Invalid/Zone_999" });

    expect(res.status).toBe(200);
    expect(userDoc.timezone).toBe("UTC");
  });

  it("links Google account to Coords user via POST /api/auth/link-google", async () => {
    const save = vi.fn().mockResolvedValue({});
    const coordsUser: any = {
      uid: "coords_u1",
      authProvider: "coords",
      email: "",
      firebaseUid: undefined,
      linkedGoogleEmail: null,
      save,
    };
    vi.mocked(User.findOne)
      .mockResolvedValueOnce(coordsUser)
      .mockResolvedValueOnce(null);
    vi.mocked(firebaseAuth).mockReturnValue({
      verifyIdToken: vi.fn().mockResolvedValue({ uid: "google_fb_1", email: "me@gmail.com" }),
    } as any);

    const res = await request(app)
      .post("/api/auth/link-google")
      .send({ idToken: "google-id-token" });

    expect(res.status).toBe(200);
    expect(coordsUser.firebaseUid).toBe("google_fb_1");
    expect(coordsUser.linkedGoogleEmail).toBe("me@gmail.com");
    expect(coordsUser.email).toBe("me@gmail.com");
  });

  it("rejects linking a Google account already bound to another Knowhere space", async () => {
    const coordsUser: any = { uid: "coords_u1", authProvider: "coords" };
    vi.mocked(User.findOne)
      .mockResolvedValueOnce(coordsUser)
      .mockResolvedValueOnce({ uid: "other_user" } as any);
    vi.mocked(firebaseAuth).mockReturnValue({
      verifyIdToken: vi.fn().mockResolvedValue({ uid: "google_fb_1", email: "taken@gmail.com" }),
    } as any);

    const res = await request(app)
      .post("/api/auth/link-google")
      .send({ idToken: "google-id-token" });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain("already linked");
  });

  it("unlinks Google account via DELETE /api/auth/link-google", async () => {
    const save = vi.fn().mockResolvedValue({});
    const coordsUser: any = {
      uid: "coords_u1",
      authProvider: "coords",
      firebaseUid: "google_fb_1",
      linkedGoogleEmail: "me@gmail.com",
      save,
    };
    vi.mocked(User.findOne).mockResolvedValue(coordsUser);

    const res = await request(app).delete("/api/auth/link-google");
    expect(res.status).toBe(200);
    expect(coordsUser.firebaseUid).toBeUndefined();
    expect(coordsUser.linkedGoogleEmail).toBeNull();
  });

  it("sets cookie with linked Coords uid when signing in via POST /api/auth/session", async () => {
    vi.mocked(firebaseAuth).mockReturnValue({
      verifyIdToken: vi.fn().mockResolvedValue({ uid: "google_fb_1", email: "me@gmail.com" }),
    } as any);
    vi.mocked(bootstrapGoogleUser).mockResolvedValue({ uid: "coords_u1" } as any);

    const { setAuthCookie } = await import("../middleware/auth.js");
    const res = await request(app)
      .post("/api/auth/session")
      .send({ idToken: "google-id-token" });

    expect(res.status).toBe(200);
    expect(setAuthCookie).toHaveBeenCalledWith(expect.anything(), "coords_u1");
  });
});
