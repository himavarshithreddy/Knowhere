import { Router, type Request, type Response } from "express";
import { requireAuth } from "../middleware/auth.js";
import { rateLimit } from "../middleware/rateLimit.js";
import {
  cancelPairingSession,
  createPairingSession,
  disconnectInstagramForUser,
  getInstagramStatusForUser,
} from "../services/instagramLinking.js";
import {
  verifyMetaWebhookChallenge,
  verifyMetaWebhookSignature,
} from "../services/instagramClient.js";
import { ingestWebhookPayload, retryInstagramEventForUser } from "../services/instagramProcessor.js";
import {
  getInstagramActivityForUser,
  updateInstagramPreferencesForUser,
} from "../services/instagramIngestion.js";

export const instagramRouter = Router();

// Public Meta Webhook Verification (GET)
instagramRouter.get("/webhook", (req: Request, res: Response) => {
  const result = verifyMetaWebhookChallenge({
    mode: req.query["hub.mode"],
    verifyToken: req.query["hub.verify_token"],
    challenge: req.query["hub.challenge"],
  });
  if (!result.valid || result.challenge === undefined) {
    return res.status(403).send("Forbidden");
  }
  return res.status(200).type("text/plain").send(result.challenge);
});

// Public Meta Webhook Event Receiver (POST)
instagramRouter.post("/webhook", async (req: Request, res: Response) => {
  const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
  const signature = req.header("x-hub-signature-256");

  if (!verifyMetaWebhookSignature(rawBody, signature)) {
    return res.status(401).json({ error: "Invalid webhook signature." });
  }

  const body = req.body;
  if (!body || body.object !== "instagram" || !Array.isArray(body.entry)) {
    return res.status(400).json({ error: "Unsupported webhook payload." });
  }

  try {
    // Persist idempotently and enqueue before acknowledging so webhook ACKs promptly
    await ingestWebhookPayload(body);
    return res.status(200).send("EVENT_RECEIVED");
  } catch (err) {
    console.error("[Instagram] Webhook persistence error:", err);
    return res.status(500).json({ error: "Failed to persist webhook event." });
  }
});

// Authenticated User Integration Management
instagramRouter.use(requireAuth);

instagramRouter.get("/", async (req: Request, res: Response) => {
  try {
    const status = await getInstagramStatusForUser(req.auth!.uid);
    res.json(status);
  } catch (err) {
    console.error("[Instagram] Failed to load status:", err);
    res.status(500).json({ error: "Failed to load Instagram integration status." });
  }
});

instagramRouter.post("/pair", rateLimit("ig-pair", 10, 60_000), async (req: Request, res: Response) => {
  try {
    const pairing = await createPairingSession(req.auth!.uid);
    res.status(201).json(pairing);
  } catch (err: any) {
    const status = err?.statusCode === 409 ? 409 : 400;
    res.status(status).json({ error: err?.message || "Could not start Instagram pairing." });
  }
});

instagramRouter.delete("/pair", async (req: Request, res: Response) => {
  try {
    await cancelPairingSession(req.auth!.uid);
    res.json({ ok: true });
  } catch (err) {
    console.error("[Instagram] Failed to cancel pairing:", err);
    res.status(500).json({ error: "Failed to cancel pairing." });
  }
});

instagramRouter.delete("/", async (req: Request, res: Response) => {
  try {
    const result = await disconnectInstagramForUser(req.auth!.uid);
    res.json({ ok: true, disconnected: result.disconnected });
  } catch (err) {
    console.error("[Instagram] Failed to disconnect:", err);
    res.status(500).json({ error: "Failed to disconnect Instagram." });
  }
});

instagramRouter.patch("/preferences", async (req: Request, res: Response) => {
  try {
    const updated = await updateInstagramPreferencesForUser(req.auth!.uid, {
      autoSave: req.body?.autoSave,
      saveReels: req.body?.saveReels,
      savePosts: req.body?.savePosts,
      defaultCategoryId: req.body?.defaultCategoryId,
    });
    res.json(updated);
  } catch (err: any) {
    const status = err?.statusCode ?? 400;
    res.status(status).json({ error: err?.message || "Failed to update Instagram preferences." });
  }
});

instagramRouter.get("/activity", async (req: Request, res: Response) => {
  try {
    const limit = Number(req.query.limit ?? 25);
    const activity = await getInstagramActivityForUser(req.auth!.uid, Number.isFinite(limit) ? limit : 25);
    res.json({ activity });
  } catch (err) {
    console.error("[Instagram] Failed to load activity:", err);
    res.status(500).json({ error: "Failed to load Instagram activity." });
  }
});

instagramRouter.post("/activity/:id/retry", async (req: Request, res: Response) => {
  try {
    const result = await retryInstagramEventForUser(req.params.id, req.auth!.uid);
    res.json(result);
  } catch (err: any) {
    const status = err?.statusCode ?? 400;
    res.status(status).json({ error: err?.message || "Could not retry Instagram activity item." });
  }
});
