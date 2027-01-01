import crypto from "node:crypto";
import type { InstagramIntegrationStatus, InstagramPairingResponse, InstagramPreferences } from "@knowhere/shared";
import { config } from "../config.js";
import {
  InstagramAccountLink,
  InstagramInboundEvent,
  InstagramPairingAttempt,
  InstagramPairingCode,
  type InstagramAccountLinkDoc,
} from "../models/Instagram.js";
import { fetchInstagramUserProfile } from "./instagramClient.js";
import { getInstagramTokenHealth } from "./instagramToken.js";

const PAIRING_CODE_PREFIX = "KH-";
const PAIRING_CHARSET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const PAIRING_RANDOM_LEN = 8;
export const PAIRING_TTL_SECONDS = 10 * 60;
const PAIRING_MAX_FAILURES = 5;
const PAIRING_ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const PAIRING_LOCKOUT_MS = 15 * 60 * 1000;

export function generatePairingCode(): string {
  const bytes = crypto.randomBytes(PAIRING_RANDOM_LEN);
  let suffix = "";
  for (let i = 0; i < PAIRING_RANDOM_LEN; i++) {
    suffix += PAIRING_CHARSET[bytes[i] % PAIRING_CHARSET.length];
  }
  return `${PAIRING_CODE_PREFIX}${suffix}`;
}

export function normalizePairingCode(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (cleaned.length !== 2 + PAIRING_RANDOM_LEN || !cleaned.startsWith("KH")) {
    return null;
  }
  return `${PAIRING_CODE_PREFIX}${cleaned.slice(2)}`;
}

export function extractPairingCodeFromText(text?: string | null): string | null {
  if (!text) return null;
  const trimmed = text.trim();
  const match = trimmed.match(/\bKH[-_\s]?([A-HJ-NP-Z2-9]{8})\b/i);
  if (!match) return null;
  return normalizePairingCode(`KH${match[1]}`);
}

export function hashPairingCode(code: string): string {
  return crypto
    .createHmac("sha256", `${config.coordsPepper}:instagram-pairing`)
    .update(code)
    .digest("hex");
}

export async function cleanupExpiredPairingCodes(): Promise<number> {
  const now = new Date();
  const res = await InstagramPairingCode.deleteMany({
    $or: [
      { expiresAt: { $lte: now } },
      { status: { $in: ["expired", "revoked"] }, updatedAt: { $lte: new Date(now.getTime() - 60 * 60 * 1000) } },
    ],
  });
  return res.deletedCount ?? 0;
}

function serializePreferences(prefs?: Partial<InstagramPreferences> | null): InstagramPreferences {
  return {
    autoSave: prefs?.autoSave ?? true,
    saveReels: prefs?.saveReels ?? true,
    savePosts: prefs?.savePosts ?? true,
    defaultCategoryId: prefs?.defaultCategoryId ?? null,
  };
}

export async function getInstagramStatusForUser(userId: string): Promise<InstagramIntegrationStatus> {
  await cleanupExpiredPairingCodes().catch(() => {});
  const now = new Date();

  const [link, pendingCode, tokenHealth] = await Promise.all([
    InstagramAccountLink.findOne({ userId }),
    InstagramPairingCode.findOne({
      userId,
      status: "pending",
      usedAt: null,
      expiresAt: { $gt: now },
    }).sort({ createdAt: -1 }),
    getInstagramTokenHealth(),
  ]);

  return {
    configured: tokenHealth.configured,
    connected: Boolean(link),
    instagramHandle: config.instagramHandle,
    tokenStatus: tokenHealth.tokenStatus,
    account: link
      ? {
          igsid: link.igsid,
          username: link.username ?? null,
          displayName: link.displayName ?? null,
          profilePicUrl: link.profilePicUrl ?? null,
          linkedAt: link.linkedAt.toISOString(),
          lastInteractionAt: link.lastInteractionAt ? link.lastInteractionAt.toISOString() : null,
        }
      : null,
    pendingPairing: !link && pendingCode
      ? {
          expiresAt: pendingCode.expiresAt.toISOString(),
          createdAt: pendingCode.createdAt.toISOString(),
        }
      : null,
    preferences: serializePreferences(link?.preferences as any),
  };
}

export async function createPairingSession(userId: string): Promise<InstagramPairingResponse> {
  await cleanupExpiredPairingCodes().catch(() => {});

  const existingLink = await InstagramAccountLink.findOne({ userId });
  if (existingLink) {
    const err = new Error("An Instagram account is already connected. Disconnect it first.");
    (err as any).statusCode = 409;
    throw err;
  }

  // Revoke any prior active pairing codes for this user
  await InstagramPairingCode.updateMany(
    { userId, status: "pending" },
    { $set: { status: "revoked" } }
  );

  const code = generatePairingCode();
  const codeHash = hashPairingCode(code);
  const expiresAt = new Date(Date.now() + PAIRING_TTL_SECONDS * 1000);

  await InstagramPairingCode.create({
    userId,
    codeHash,
    status: "pending",
    expiresAt,
    usedAt: null,
  });

  return {
    code,
    expiresAt: expiresAt.toISOString(),
    ttlSeconds: PAIRING_TTL_SECONDS,
    instagramHandle: config.instagramHandle,
  };
}

export async function cancelPairingSession(userId: string): Promise<void> {
  await InstagramPairingCode.updateMany(
    { userId, status: "pending" },
    { $set: { status: "revoked" } }
  );
}

export type RedeemPairingOutcome =
  | {
      ok: true;
      userId: string;
      alreadyLinkedSameUser: boolean;
      link: InstagramAccountLinkDoc;
      replyText: string;
    }
  | {
      ok: false;
      reason: "locked_out" | "invalid_or_expired" | "ig_already_linked" | "user_already_linked";
      replyText: string;
    };

async function recordFailedPairingAttempt(
  igsid: string,
  existing?: { failedCount: number; windowStartAt: Date; lockedUntil?: Date | null } | null
): Promise<{ lockedOut: boolean }> {
  const now = new Date();
  const doc = existing !== undefined ? existing : await InstagramPairingAttempt.findOne({ igsid });
  if (doc && doc.lockedUntil && doc.lockedUntil.getTime() > now.getTime()) {
    return { lockedOut: true };
  }

  const windowExpired = !doc || now.getTime() - doc.windowStartAt.getTime() > PAIRING_ATTEMPT_WINDOW_MS;
  const nextCount = windowExpired ? 1 : doc.failedCount + 1;
  const lockedUntil = nextCount >= PAIRING_MAX_FAILURES ? new Date(now.getTime() + PAIRING_LOCKOUT_MS) : null;
  const expiresAt = new Date(now.getTime() + Math.max(PAIRING_ATTEMPT_WINDOW_MS, PAIRING_LOCKOUT_MS) + 60_000);

  await InstagramPairingAttempt.findOneAndUpdate(
    { igsid },
    {
      $set: {
        failedCount: nextCount,
        windowStartAt: windowExpired ? now : doc.windowStartAt,
        lockedUntil,
        expiresAt,
      },
    },
    { upsert: true }
  );

  return { lockedOut: Boolean(lockedUntil) };
}

export async function redeemPairingCode(igsid: string, rawCode: string): Promise<RedeemPairingOutcome> {
  const now = new Date();

  const attemptDoc = await InstagramPairingAttempt.findOne({ igsid });
  if (attemptDoc?.lockedUntil && attemptDoc.lockedUntil.getTime() > now.getTime()) {
    return {
      ok: false,
      reason: "locked_out",
      replyText: "Too many invalid pairing attempts. Please wait 15 minutes and generate a fresh code in Knowhere Settings.",
    };
  }

  const normalized = normalizePairingCode(rawCode);
  if (!normalized) {
    const { lockedOut } = await recordFailedPairingAttempt(igsid, attemptDoc);
    return {
      ok: false,
      reason: lockedOut ? "locked_out" : "invalid_or_expired",
      replyText: lockedOut
        ? "Too many invalid pairing attempts. Please wait 15 minutes and generate a fresh code in Knowhere Settings."
        : "That pairing code doesn't look valid. Generate a fresh code in Knowhere Settings -> Integrations -> Instagram.",
    };
  }

  const codeHash = hashPairingCode(normalized);

  // Check pre-existing conflicts BEFORE consuming or atomically validate
  const pending = await InstagramPairingCode.findOne({
    codeHash,
    status: "pending",
    usedAt: null,
    expiresAt: { $gt: now },
  });

  if (!pending) {
    const { lockedOut } = await recordFailedPairingAttempt(igsid, attemptDoc);
    return {
      ok: false,
      reason: lockedOut ? "locked_out" : "invalid_or_expired",
      replyText: lockedOut
        ? "Too many invalid pairing attempts. Please wait 15 minutes and generate a fresh code in Knowhere Settings."
        : "This pairing code is invalid or has expired. Please generate a new code in Knowhere Settings -> Integrations -> Instagram.",
    };
  }

  // Check conflicting account links before permanently consuming the code
  const [existingByIgsid, existingByUser] = await Promise.all([
    InstagramAccountLink.findOne({ igsid }),
    InstagramAccountLink.findOne({ userId: pending.userId }),
  ]);

  if (existingByIgsid && existingByIgsid.userId !== pending.userId) {
    return {
      ok: false,
      reason: "ig_already_linked",
      replyText: "This Instagram account is already connected to another Knowhere account. Disconnect it from that account first.",
    };
  }

  if (existingByUser && existingByUser.igsid !== igsid) {
    return {
      ok: false,
      reason: "user_already_linked",
      replyText: "That Knowhere account is already linked to a different Instagram account. Disconnect it in Settings first.",
    };
  }

  // Atomically consume the one-time code so concurrent duplicate deliveries cannot reuse it
  const consumed = await InstagramPairingCode.findOneAndUpdate(
    {
      _id: pending._id,
      status: "pending",
      usedAt: null,
      expiresAt: { $gt: now },
    },
    {
      $set: {
        status: "consumed",
        usedAt: now,
        consumedByIgsid: igsid,
      },
    },
    { new: true }
  );

  if (!consumed) {
    return {
      ok: false,
      reason: "invalid_or_expired",
      replyText: "This pairing code was already used or expired. Please generate a new code in Knowhere Settings.",
    };
  }

  // Clear any failed attempt counter on success
  await InstagramPairingAttempt.deleteOne({ igsid }).catch(() => {});

  if (existingByIgsid && existingByIgsid.userId === pending.userId) {
    existingByIgsid.lastInteractionAt = now;
    await existingByIgsid.save();
    return {
      ok: true,
      userId: pending.userId,
      alreadyLinkedSameUser: true,
      link: existingByIgsid,
      replyText: "Your Instagram account is already connected to Knowhere! Share any Reel or post with me to save it to your library.",
    };
  }

  const profile = await fetchInstagramUserProfile(igsid);

  try {
    const link = await InstagramAccountLink.create({
      userId: pending.userId,
      igsid,
      username: profile?.username ?? null,
      displayName: profile?.displayName ?? null,
      profilePicUrl: profile?.profilePicUrl ?? null,
      status: "connected",
      linkedAt: now,
      lastInteractionAt: now,
      preferences: {
        autoSave: true,
        saveReels: true,
        savePosts: true,
        defaultCategoryId: null,
      },
    });

    return {
      ok: true,
      userId: pending.userId,
      alreadyLinkedSameUser: false,
      link,
      replyText: "Connected! Your Instagram account is now linked to Knowhere. Share any Reel or post with me to save it to your library.",
    };
  } catch (err: any) {
    if (err?.code === 11000) {
      return {
        ok: false,
        reason: "ig_already_linked",
        replyText: "This Instagram account or Knowhere space is already connected. Check Settings -> Integrations -> Instagram.",
      };
    }
    throw err;
  }
}

export async function disconnectInstagramForUser(userId: string): Promise<{ disconnected: boolean }> {
  const [linkRes] = await Promise.all([
    InstagramAccountLink.deleteOne({ userId }),
    InstagramPairingCode.deleteMany({ userId }),
  ]);
  return { disconnected: (linkRes.deletedCount ?? 0) > 0 };
}

export async function deleteInstagramDataForUser(userId: string): Promise<void> {
  await Promise.all([
    InstagramAccountLink.deleteMany({ userId }),
    InstagramPairingCode.deleteMany({ userId }),
    InstagramInboundEvent.deleteMany({ userId }),
  ]);
}
