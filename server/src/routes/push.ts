import { Router } from "express";
import webpush from "web-push";
import { requireAuth } from "../middleware/auth.js";
import crypto from "node:crypto";
import { User } from "../models/index.js";
import { NotificationLedger } from "../models/EventLog.js";
import { generatePushPayloadsForUser } from "../services/pushCron.js";
import { config } from "../config.js";
import { firebaseMessaging } from "../firebase.js";

// Initialize web-push with VAPID keys
try {
  webpush.setVapidDetails(
    config.vapidSubject,
    config.vapidPublicKey,
    config.vapidPrivateKey
  );
} catch (err) {
  console.warn("Failed to set VAPID details for web-push. Push notifications will not work.", err);
}

export const pushRouter = Router();

export function signAckToken(notifId: string): string {
  const hmac = crypto.createHmac("sha256", config.jwtSecret);
  hmac.update(notifId);
  return `${notifId}.${hmac.digest("hex")}`;
}

export function verifyAckToken(ackToken: string): string | null {
  const dotIndex = ackToken.lastIndexOf(".");
  if (dotIndex === -1) return null;

  const notifId = ackToken.substring(0, dotIndex);
  const signature = ackToken.substring(dotIndex + 1);

  const hmac = crypto.createHmac("sha256", config.jwtSecret);
  hmac.update(notifId);
  const expected = hmac.digest("hex");

  if (signature.length !== expected.length) return null;
  const valid = crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));

  return valid ? notifId : null;
}

pushRouter.post("/ack", async (req, res) => {
  const { ackToken, action } = req.body;
  if (!ackToken || typeof ackToken !== "string") {
    return res.status(400).json({ error: "ackToken required" });
  }

  const notifId = verifyAckToken(ackToken);
  if (!notifId) {
    return res.status(403).json({ error: "Invalid token" });
  }

  try {
    const now = new Date();
    if (action === "dismissed") {
      await NotificationLedger.findByIdAndUpdate(notifId, {
        dismissedAt: now,
      });
    } else {
      await NotificationLedger.findByIdAndUpdate(notifId, {
        clicked: true,
        clickedAt: now,
        openedAt: now,
      });
    }
  } catch (err) {
    console.error("[Push Ack] Failed to update ledger:", err);
  }

  res.json({ ok: true });
});

pushRouter.use(requireAuth);

pushRouter.get("/public-key", (req, res) => {
  res.json({ publicKey: config.vapidPublicKey });
});

pushRouter.post("/subscribe", async (req, res) => {
  try {
    const subscription = req.body;
    
    if (!subscription || !subscription.endpoint || !subscription.keys) {
      return res.status(400).json({ error: "Invalid subscription object." });
    }

    const user = await User.findOne({ uid: req.auth!.uid });
    if (!user) return res.status(404).json({ error: "User not found." });

    // Clean up existing invalid subscriptions and check for duplicate
    user.pushSubscriptions = (user.pushSubscriptions || []).filter(sub => 
      sub && sub.endpoint && sub.keys && sub.keys.auth && sub.keys.p256dh
    ) as any;

    const existing = user.pushSubscriptions.find(sub => sub.endpoint === subscription.endpoint);
    if (!existing) {
      user.pushSubscriptions.push(subscription);
    }
    await user.save();

    res.status(201).json({ ok: true });
  } catch (err: any) {
    console.error("[Push Subscribe] Error:", err);
    res.status(500).json({ error: err.message || "Failed to subscribe." });
  }
});

pushRouter.post("/unsubscribe", async (req, res) => {
  try {
    const { endpoint } = req.body;
    if (!endpoint) return res.status(400).json({ error: "Endpoint required." });

    const user = await User.findOne({ uid: req.auth!.uid });
    if (!user) return res.status(404).json({ error: "User not found." });

    // Filter out the endpoint and sanitize any invalid entries
    user.pushSubscriptions = (user.pushSubscriptions || []).filter(sub => 
      sub && sub.endpoint && sub.endpoint !== endpoint && sub.keys && sub.keys.auth && sub.keys.p256dh
    ) as any;
    await user.save();

    res.json({ ok: true });
  } catch (err: any) {
    console.error("[Push Unsubscribe] Error:", err);
    res.status(500).json({ error: err.message || "Failed to unsubscribe." });
  }
});

pushRouter.post("/test", async (req, res) => {
  try {
    console.log(`[Push Test] Received request to trigger test push from user uid: ${req.auth?.uid}`);
    const user = await User.findOne({ uid: req.auth!.uid });
    if (!user) {
      console.error(`[Push Test] User not found for uid: ${req.auth?.uid}`);
      return res.status(404).json({ error: "User not found." });
    }

    // Sanitize in-memory pushSubscriptions before working with them
    user.pushSubscriptions = (user.pushSubscriptions || []).filter(sub => 
      sub && sub.endpoint && sub.keys && sub.keys.auth && sub.keys.p256dh
    ) as any;

    const fcmCount = Array.isArray(user.fcmTokens) ? user.fcmTokens.length : 0;
    console.log(`[Push Test] User found. WebPush count: ${user.pushSubscriptions?.length || 0}, FCM count: ${fcmCount}`);
    if ((!user.pushSubscriptions || user.pushSubscriptions.length === 0) && fcmCount === 0) {
      return res.status(400).json({ error: "No active push subscriptions or FCM devices found for this user." });
    }

    const title = "Test Connection";
    const body = "This is a test push notification from Knowhere! It is working successfully.";
    const payload = JSON.stringify({
      title,
      body,
      url: "/dashboard"
    });

    let sentCount = 0;
    let failCount = 0;

    for (let i = user.pushSubscriptions.length - 1; i >= 0; i--) {
      const sub = user.pushSubscriptions[i];
      console.log(`[Push Test] Sending test push to endpoint: ${sub.endpoint}`);
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: sub.keys as any },
          payload,
          { headers: { Urgency: "high" }, TTL: 86400 }
        );
        console.log(`[Push Test] Successfully sent test notification to endpoint: ${sub.endpoint}`);
        sentCount++;
      } catch (err: any) {
        console.error(`[Push Test] Failed to send to endpoint ${sub.endpoint}:`, err);
        failCount++;
        if (err.statusCode === 410 || err.statusCode === 404) {
          console.warn(`[Push Test] Subscription expired or gone (status ${err.statusCode}). Removing subscription.`);
          user.pushSubscriptions.splice(i, 1);
        }
      }
    }

    if (failCount > 0 || user.isModified("pushSubscriptions")) {
      console.log(`[Push Test] Saving user push subscriptions updates after ${failCount} failures or sanitization...`);
      await user.save();
    }

    const fcmRes = await sendFcmToUser(user, title, body, { route: "dashboard", type: "test" });

    res.json({
      ok: true,
      sentCount: sentCount + fcmRes.sentCount,
      failCount: failCount + fcmRes.failCount,
      webSent: sentCount,
      fcmSent: fcmRes.sentCount
    });
  } catch (err: any) {
    console.error("[Push Test] Error:", err);
    res.status(500).json({ error: err.message || "Failed to trigger test push." });
  }
});

pushRouter.post("/trigger-daily", async (req, res) => {
  try {
    console.log(`[Push Daily] Received request to trigger daily push from user uid: ${req.auth?.uid}`);
    const user = await User.findOne({ uid: req.auth!.uid });
    if (!user) {
      console.error(`[Push Daily] User not found for uid: ${req.auth?.uid}`);
      return res.status(404).json({ error: "User not found." });
    }

    // Sanitize in-memory pushSubscriptions before working with them
    user.pushSubscriptions = (user.pushSubscriptions || []).filter(sub => 
      sub && sub.endpoint && sub.keys && sub.keys.auth && sub.keys.p256dh
    ) as any;

    const fcmCount = Array.isArray(user.fcmTokens) ? user.fcmTokens.length : 0;
    console.log(`[Push Daily] User found. WebPush count: ${user.pushSubscriptions?.length || 0}, FCM count: ${fcmCount}`);
    if ((!user.pushSubscriptions || user.pushSubscriptions.length === 0) && fcmCount === 0) {
      return res.status(400).json({ error: "No active push subscriptions or FCM devices found." });
    }

    console.log(`[Push Daily] Generating recommendations for user: ${user.uid}`);
    const toSend = await generatePushPayloadsForUser(user.uid);
    console.log(`[Push Daily] Generated ${toSend.length} recommendations to send:`, JSON.stringify(toSend));
    
    if (toSend.length === 0) {
      return res.json({ ok: true, message: "No recommendations to send.", sentCount: 0 });
    }

    let sentCount = 0;
    let failCount = 0;
    let fcmSent = 0;
    for (const notif of toSend) {
      const payload = JSON.stringify(notif);
      for (let i = user.pushSubscriptions.length - 1; i >= 0; i--) {
        const sub = user.pushSubscriptions[i];
        console.log(`[Push Daily] Sending payload to endpoint: ${sub.endpoint}`);
        try {
          await webpush.sendNotification(
            { endpoint: sub.endpoint, keys: sub.keys as any }, 
            payload,
            { headers: { Urgency: "high" }, TTL: 86400 }
          );
          console.log(`[Push Daily] Successfully sent notification to endpoint: ${sub.endpoint}`);
          sentCount++;
        } catch (err: any) {
          console.error(`[Push Daily] Failed to send notification to endpoint ${sub.endpoint}:`, err);
          failCount++;
          if (err.statusCode === 410 || err.statusCode === 404) {
            console.warn(`[Push Daily] Subscription expired or gone (status ${err.statusCode}). Removing subscription.`);
            user.pushSubscriptions.splice(i, 1);
          }
        }
      }

      if (fcmCount > 0) {
        const fcmRes = await sendFcmToUser(user, notif.title, notif.body, {
          route: notif.url || "/dashboard",
          ...(notif.ackToken ? { ackToken: notif.ackToken } : {})
        });
        fcmSent += fcmRes.sentCount;
        failCount += fcmRes.failCount;
      }
    }

    if (user.isModified("pushSubscriptions")) {
      await user.save();
    }

    return res.json({ ok: true, sentCount: sentCount + fcmSent, webSent: sentCount, fcmSent, failCount, sentPayloads: toSend });
  } catch (err: any) {
    console.error("[Push Daily] Error:", err);
    res.status(500).json({ error: err.message || "Failed to trigger daily push." });
  }
});

pushRouter.post("/fcm-register", async (req, res) => {
  try {
    const token = typeof req.body?.token === "string" ? req.body.token.trim() : "";
    if (!token) {
      return res.status(400).json({ error: "FCM token is required." });
    }

    const user = await User.findOne({ uid: req.auth!.uid });
    if (!user) return res.status(404).json({ error: "User not found." });

    const existing = Array.isArray(user.fcmTokens) ? user.fcmTokens : [];
    if (!existing.includes(token)) {
      user.fcmTokens = [...existing, token].slice(-10);
      await user.save();
    }

    res.status(201).json({ ok: true });
  } catch (err: any) {
    console.error("[FCM Register] Error:", err);
    res.status(500).json({ error: err.message || "Failed to register FCM token." });
  }
});

pushRouter.post("/fcm-unregister", async (req, res) => {
  try {
    const token = typeof req.body?.token === "string" ? req.body.token.trim() : "";
    if (!token) {
      return res.status(400).json({ error: "FCM token is required." });
    }

    const user = await User.findOne({ uid: req.auth!.uid });
    if (!user) return res.status(404).json({ error: "User not found." });

    user.fcmTokens = (user.fcmTokens || []).filter((t) => t !== token);
    await user.save();
    res.json({ ok: true });
  } catch (err: any) {
    console.error("[FCM Unregister] Error:", err);
    res.status(500).json({ error: err.message || "Failed to unregister FCM token." });
  }
});

export async function sendFcmToUser(
  user: { fcmTokens?: string[]; save: () => Promise<unknown> },
  title: string,
  body: string,
  data: Record<string, string> = {}
) {
  const tokens = user.fcmTokens || [];
  if (tokens.length === 0) return { sentCount: 0, failCount: 0 };

  const response = await firebaseMessaging().sendEachForMulticast({
    tokens,
    notification: { title, body },
    data
  });

  if (response.failureCount > 0) {
    const invalidTokens = new Set<string>();
    response.responses.forEach((resp, idx) => {
      const code = resp.error?.code;
      if (
        code === "messaging/registration-token-not-registered" ||
        code === "messaging/invalid-registration-token"
      ) {
        invalidTokens.add(tokens[idx]);
      }
    });
    if (invalidTokens.size > 0) {
      user.fcmTokens = tokens.filter((t) => !invalidTokens.has(t));
      await user.save();
    }
  }

  return { sentCount: response.successCount, failCount: response.failureCount };
}
