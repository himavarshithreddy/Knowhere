import crypto from "node:crypto";
import express from "express";
import request from "supertest";
import { describe, it, expect, vi, beforeEach } from "vitest";

const {
  getStatusMock,
  createPairingMock,
  cancelPairingMock,
  disconnectMock,
  ingestWebhookMock,
  updatePrefsMock,
  getActivityMock,
  retryActivityMock,
} = vi.hoisted(() => ({
  getStatusMock: vi.fn(),
  createPairingMock: vi.fn(),
  cancelPairingMock: vi.fn(),
  disconnectMock: vi.fn(),
  ingestWebhookMock: vi.fn(),
  updatePrefsMock: vi.fn(),
  getActivityMock: vi.fn(),
  retryActivityMock: vi.fn(),
}));

vi.mock("../config.js", () => ({
  config: {
    instagramAppSecret: "meta-app-secret",
    instagramWebhookVerifyToken: "meta-verify-secret",
    instagramHandle: "knowhere.space",
    instagramGraphBaseUrl: "https://graph.instagram.com",
    instagramGraphVersion: "v21.0",
    coordsPepper: "pepper",
  },
}));

vi.mock("../middleware/auth.js", () => ({
  requireAuth: (req: any, res: any, next: any) => {
    if (req.headers["x-test-unauth"] === "1") {
      return res.status(401).json({ error: "Sign in is required." });
    }
    req.auth = { uid: "u-ig-1" };
    next();
  },
}));

vi.mock("../services/instagramLinking.js", async () => {
  const actual = await vi.importActual<typeof import("../services/instagramLinking.js")>("../services/instagramLinking.js");
  return {
    ...actual,
    getInstagramStatusForUser: getStatusMock,
    createPairingSession: createPairingMock,
    cancelPairingSession: cancelPairingMock,
    disconnectInstagramForUser: disconnectMock,
  };
});

vi.mock("../services/instagramProcessor.js", () => ({
  ingestWebhookPayload: ingestWebhookMock,
  retryInstagramEventForUser: retryActivityMock,
}));

vi.mock("../services/instagramIngestion.js", () => ({
  updateInstagramPreferencesForUser: updatePrefsMock,
  getInstagramActivityForUser: getActivityMock,
}));

import { instagramRouter } from "./instagram.js";

function buildApp() {
  const app = express();
  app.use(express.json({
    verify: (req, _res, buf) => {
      (req as any).rawBody = buf;
    },
  }));
  app.use("/api/integrations/instagram", instagramRouter);
  return app;
}

function signPayload(payload: object, secret = "meta-app-secret") {
  const raw = JSON.stringify(payload);
  const sig = `sha256=${crypto.createHmac("sha256", secret).update(raw).digest("hex")}`;
  return { raw, sig };
}

describe("instagram route (Phase 1 & Phase 2)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ingestWebhookMock.mockResolvedValue({ receivedCount: 1, queuedCount: 1, duplicateCount: 0 });
  });

  it("verifies Meta webhook GET challenge and rejects invalid verify tokens", async () => {
    const app = buildApp();
    const ok = await request(app)
      .get("/api/integrations/instagram/webhook")
      .query({
        "hub.mode": "subscribe",
        "hub.verify_token": "meta-verify-secret",
        "hub.challenge": "123456789",
      });
    expect(ok.status).toBe(200);
    expect(ok.text).toBe("123456789");

    const bad = await request(app)
      .get("/api/integrations/instagram/webhook")
      .query({
        "hub.mode": "subscribe",
        "hub.verify_token": "wrong-token",
        "hub.challenge": "123456789",
      });
    expect(bad.status).toBe(403);
  });

  it("rejects POST /webhook with missing or tampered X-Hub-Signature-256", async () => {
    const app = buildApp();
    const payload = { object: "instagram", entry: [] };

    const missing = await request(app)
      .post("/api/integrations/instagram/webhook")
      .send(payload);
    expect(missing.status).toBe(401);

    const tampered = await request(app)
      .post("/api/integrations/instagram/webhook")
      .set("x-hub-signature-256", "sha256=0000000000000000000000000000000000000000000000000000000000000000")
      .send(payload);
    expect(tampered.status).toBe(401);
  });

  it("accepts signed webhook DM, persists/enqueues payload, and acknowledges promptly", async () => {
    const app = buildApp();

    const payload = {
      object: "instagram",
      entry: [
        {
          id: "ig-official-1",
          time: 1740000000000,
          messaging: [
            {
              sender: { id: "ig-sender-1" },
              recipient: { id: "ig-official-1" },
              timestamp: 1740000000000,
              message: { mid: "mid-1", text: "KH-ABCD2345" },
            },
          ],
        },
      ],
    };
    const { raw, sig } = signPayload(payload);

    const res = await request(app)
      .post("/api/integrations/instagram/webhook")
      .set("Content-Type", "application/json")
      .set("x-hub-signature-256", sig)
      .send(raw);

    expect(res.status).toBe(200);
    expect(res.text).toBe("EVENT_RECEIVED");
    expect(ingestWebhookMock).toHaveBeenCalledWith(payload);
  });

  it("requires auth for user integration routes and handles status, pair, cancel, and disconnect", async () => {
    const app = buildApp();

    const unauth = await request(app)
      .get("/api/integrations/instagram")
      .set("x-test-unauth", "1");
    expect(unauth.status).toBe(401);

    getStatusMock.mockResolvedValueOnce({
      configured: true,
      connected: false,
      instagramHandle: "knowhere.space",
      tokenStatus: "active",
      account: null,
      pendingPairing: null,
      preferences: { autoSave: true, saveReels: true, savePosts: true, defaultCategoryId: null },
    });
    const statusRes = await request(app).get("/api/integrations/instagram");
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.connected).toBe(false);

    createPairingMock.mockResolvedValueOnce({
      code: "KH-TEST1234",
      expiresAt: "2027-01-01T00:10:00.000Z",
      ttlSeconds: 600,
      instagramHandle: "knowhere.space",
    });
    const pairRes = await request(app).post("/api/integrations/instagram/pair");
    expect(pairRes.status).toBe(201);
    expect(pairRes.body.code).toBe("KH-TEST1234");

    cancelPairingMock.mockResolvedValueOnce(undefined);
    const cancelRes = await request(app).delete("/api/integrations/instagram/pair");
    expect(cancelRes.status).toBe(200);

    disconnectMock.mockResolvedValueOnce({ disconnected: true });
    const discRes = await request(app).delete("/api/integrations/instagram");
    expect(discRes.status).toBe(200);
    expect(discRes.body.disconnected).toBe(true);

    updatePrefsMock.mockResolvedValueOnce({
      autoSave: true,
      saveReels: false,
      savePosts: true,
      defaultCategoryId: "cat-1",
    });
    const prefRes = await request(app)
      .patch("/api/integrations/instagram/preferences")
      .send({ saveReels: false, defaultCategoryId: "cat-1" });
    expect(prefRes.status).toBe(200);
    expect(prefRes.body.saveReels).toBe(false);

    getActivityMock.mockResolvedValueOnce([
      { id: "ev-1", mid: "m-1", classification: "reel", status: "saved", canRetry: false },
    ]);
    const actRes = await request(app).get("/api/integrations/instagram/activity");
    expect(actRes.status).toBe(200);
    expect(actRes.body.activity).toHaveLength(1);

    retryActivityMock.mockResolvedValueOnce({ ok: true, status: "queued" });
    const retryRes = await request(app).post("/api/integrations/instagram/activity/ev-1/retry");
    expect(retryRes.status).toBe(200);
    expect(retryRes.body.status).toBe("queued");
  });
});
