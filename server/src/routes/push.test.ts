import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";

const {
  userFindOneMock,
  ledgerFindByIdAndUpdateMock,
  generatePayloadsMock,
  webpushSendMock,
  sendMulticastMock,
} = vi.hoisted(() => ({
  userFindOneMock: vi.fn(),
  ledgerFindByIdAndUpdateMock: vi.fn(),
  generatePayloadsMock: vi.fn(),
  webpushSendMock: vi.fn(),
  sendMulticastMock: vi.fn(),
}));

vi.mock("web-push", () => ({
  default: {
    setVapidDetails: vi.fn(),
    sendNotification: webpushSendMock,
  },
}));
vi.mock("../middleware/auth.js", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.auth = { uid: "u-push" };
    next();
  },
}));
vi.mock("../config.js", () => ({
  config: {
    jwtSecret: "test-jwt-secret",
    vapidSubject: "mailto:test@example.com",
    vapidPublicKey: "pub-key",
    vapidPrivateKey: "priv-key",
  },
}));
vi.mock("../models/index.js", () => ({
  User: { findOne: userFindOneMock },
}));
vi.mock("../models/EventLog.js", () => ({
  NotificationLedger: { findByIdAndUpdate: ledgerFindByIdAndUpdateMock },
}));
vi.mock("../services/pushCron.js", () => ({
  generatePushPayloadsForUser: generatePayloadsMock,
}));
vi.mock("../firebase.js", () => ({
  firebaseMessaging: () => ({ sendEachForMulticast: sendMulticastMock }),
}));

import { pushRouter, signAckToken, verifyAckToken, sendFcmToUser } from "./push.js";

describe("push route & helpers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ledgerFindByIdAndUpdateMock.mockResolvedValue({});
  });

  const makeApp = () => {
    const app = express();
    app.use(express.json());
    app.use("/api/push", pushRouter);
    return app;
  };

  it("signs and verifies ack tokens, rejecting tampered or malformed tokens", () => {
    const token = signAckToken("notif-123");
    expect(verifyAckToken(token)).toBe("notif-123");
    expect(verifyAckToken("no-dot")).toBeNull();
    expect(verifyAckToken("notif-123.short")).toBeNull();
    expect(verifyAckToken(`notif-123.${"0".repeat(64)}`)).toBeNull();
  });

  it("POST /ack records clicked and dismissed actions", async () => {
    const app = makeApp();
    expect((await request(app).post("/api/push/ack").send({})).status).toBe(400);
    expect((await request(app).post("/api/push/ack").send({ ackToken: "bad.tok" })).status).toBe(403);

    const token = signAckToken("led-1");
    expect((await request(app).post("/api/push/ack").send({ ackToken: token })).status).toBe(200);
    expect(ledgerFindByIdAndUpdateMock).toHaveBeenCalledWith(
      "led-1",
      expect.objectContaining({ clicked: true })
    );

    await request(app).post("/api/push/ack").send({ ackToken: token, action: "dismissed" });
    expect(ledgerFindByIdAndUpdateMock).toHaveBeenLastCalledWith(
      "led-1",
      expect.objectContaining({ dismissedAt: expect.any(Date) })
    );
  });

  it("GET /public-key, POST /subscribe, and POST /unsubscribe work cleanly", async () => {
    const app = makeApp();
    const pub = await request(app).get("/api/push/public-key");
    expect(pub.body.publicKey).toBe("pub-key");

    expect((await request(app).post("/api/push/subscribe").send({})).status).toBe(400);

    const save = vi.fn().mockResolvedValue(undefined);
    const user: any = { pushSubscriptions: [], save };
    userFindOneMock.mockResolvedValueOnce(user);
    const sub = { endpoint: "https://p/1", keys: { auth: "a", p256dh: "p" } };
    expect((await request(app).post("/api/push/subscribe").send(sub)).status).toBe(201);
    expect(user.pushSubscriptions).toHaveLength(1);

    expect((await request(app).post("/api/push/unsubscribe").send({})).status).toBe(400);
    userFindOneMock.mockResolvedValueOnce(user);
    expect((await request(app).post("/api/push/unsubscribe").send({ endpoint: "https://p/1" })).status).toBe(200);
    expect(user.pushSubscriptions).toHaveLength(0);
  });

  it("POST /test and POST /trigger-daily handle web push + FCM + 410 pruning", async () => {
    const app = makeApp();
    const save = vi.fn().mockResolvedValue(undefined);
    userFindOneMock.mockResolvedValueOnce({ pushSubscriptions: [], fcmTokens: [] });
    expect((await request(app).post("/api/push/test")).status).toBe(400);

    const user: any = {
      uid: "u-push",
      pushSubscriptions: [{ endpoint: "https://p/gone", keys: { auth: "a", p256dh: "p" } }],
      fcmTokens: ["tok-1"],
      isModified: () => true,
      save,
    };
    userFindOneMock.mockResolvedValueOnce(user);
    webpushSendMock.mockRejectedValueOnce({ statusCode: 410 });
    sendMulticastMock.mockResolvedValueOnce({ successCount: 1, failureCount: 0, responses: [{ success: true }] });

    const testRes = await request(app).post("/api/push/test");
    expect(testRes.status).toBe(200);
    expect(testRes.body.fcmSent).toBe(1);
    expect(user.pushSubscriptions).toHaveLength(0);

    userFindOneMock.mockResolvedValueOnce({ uid: "u-push", pushSubscriptions: [], fcmTokens: ["tok-1"], save });
    generatePayloadsMock.mockResolvedValueOnce([]);
    const emptyDaily = await request(app).post("/api/push/trigger-daily");
    expect(emptyDaily.body.sentCount).toBe(0);

    userFindOneMock.mockResolvedValueOnce({
      uid: "u-push",
      pushSubscriptions: [{ endpoint: "https://p/ok", keys: { auth: "a", p256dh: "p" } }],
      fcmTokens: ["tok-1"],
      isModified: () => false,
      save,
    });
    generatePayloadsMock.mockResolvedValueOnce([{ title: "Nebula", body: "Read", url: "/library", ackToken: "a.b" }]);
    webpushSendMock.mockResolvedValueOnce({});
    sendMulticastMock.mockResolvedValueOnce({ successCount: 1, failureCount: 0, responses: [{ success: true }] });

    const dailyRes = await request(app).post("/api/push/trigger-daily");
    expect(dailyRes.status).toBe(200);
    expect(dailyRes.body.sentCount).toBe(2);
  });

  it("POST /fcm-register, /fcm-unregister, and sendFcmToUser prune invalid tokens", async () => {
    const app = makeApp();
    expect((await request(app).post("/api/push/fcm-register").send({ token: "" })).status).toBe(400);

    const save = vi.fn().mockResolvedValue(undefined);
    const user: any = { fcmTokens: ["old"], save };
    userFindOneMock.mockResolvedValueOnce(user);
    expect((await request(app).post("/api/push/fcm-register").send({ token: "new-tok" })).status).toBe(201);
    expect(user.fcmTokens).toEqual(["old", "new-tok"]);

    userFindOneMock.mockResolvedValueOnce(user);
    expect((await request(app).post("/api/push/fcm-unregister").send({ token: "old" })).status).toBe(200);
    expect(user.fcmTokens).toEqual(["new-tok"]);

    expect(await sendFcmToUser({ fcmTokens: [], save }, "T", "B")).toEqual({ sentCount: 0, failCount: 0 });

    const fcmUser = { fcmTokens: ["valid", "stale"], save };
    sendMulticastMock.mockResolvedValueOnce({
      successCount: 1,
      failureCount: 1,
      responses: [
        { success: true },
        { success: false, error: { code: "messaging/registration-token-not-registered" } },
      ],
    });
    const res = await sendFcmToUser(fcmUser, "T", "B", { route: "/dashboard" });
    expect(res).toEqual({ sentCount: 1, failCount: 1 });
    expect(fcmUser.fcmTokens).toEqual(["valid"]);
  });

  it("returns 404 across push endpoints when user is not found", async () => {
    const app = makeApp();
    userFindOneMock.mockResolvedValue(null);

    expect((await request(app).post("/api/push/subscribe").send({ endpoint: "https://p/1", keys: {} })).status).toBe(404);
    expect((await request(app).post("/api/push/unsubscribe").send({ endpoint: "https://p/1" })).status).toBe(404);
    expect((await request(app).post("/api/push/test")).status).toBe(404);
    expect((await request(app).post("/api/push/trigger-daily")).status).toBe(404);
    expect((await request(app).post("/api/push/fcm-register").send({ token: "t" })).status).toBe(404);
    expect((await request(app).post("/api/push/fcm-unregister").send({ token: "t" })).status).toBe(404);
  });
});
