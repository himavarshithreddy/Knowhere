import crypto from "node:crypto";
import { config } from "../config.js";
import { InstagramAppCredential } from "../models/Instagram.js";
import type { InstagramTokenStatus } from "@knowhere/shared";

const TOKEN_REFRESH_MIN_AGE_MS = 24 * 60 * 60 * 1000;
const TOKEN_EXPIRING_SOON_MS = 14 * 24 * 60 * 60 * 1000;
const DEFAULT_LONG_LIVED_TTL_SEC = 60 * 24 * 60 * 60;

function deriveEncryptionKey(): Buffer {
  const secret = config.instagramTokenEncryptionKey || config.jwtSecret;
  return crypto.createHash("sha256").update(`knowhere-ig-token:${secret}`).digest();
}

export function encryptSecret(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const key = deriveEncryptionKey();
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptSecret(ciphertext: string): string {
  const parts = ciphertext.split(".");
  if (parts.length !== 3) throw new Error("Invalid encrypted secret format.");
  const [ivB64, tagB64, dataB64] = parts;
  const iv = Buffer.from(ivB64, "base64url");
  const tag = Buffer.from(tagB64, "base64url");
  const data = Buffer.from(dataB64, "base64url");
  const key = deriveEncryptionKey();
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

function computeTokenStatus(expiresAt?: Date | null, storedStatus?: string | null): InstagramTokenStatus {
  if (storedStatus === "invalid") return "invalid";
  if (storedStatus === "expired") return "expired";
  if (!expiresAt) return "active";
  const remainingMs = expiresAt.getTime() - Date.now();
  if (remainingMs <= 0) return "expired";
  if (remainingMs <= TOKEN_EXPIRING_SOON_MS) return "expiring_soon";
  return "active";
}

export function isInstagramWebhookConfigured(): boolean {
  return Boolean(config.instagramAppSecret && config.instagramWebhookVerifyToken);
}

export async function saveInstagramAccessToken(params: {
  accessToken: string;
  expiresInSeconds?: number | null;
  accountId?: string;
  tokenType?: "instagram_user" | "page";
}) {
  const encrypted = encryptSecret(params.accessToken);
  const now = new Date();
  const expiresAt = params.expiresInSeconds && params.expiresInSeconds > 0
    ? new Date(now.getTime() + params.expiresInSeconds * 1000)
    : null;

  await InstagramAppCredential.findOneAndUpdate(
    { key: "official" },
    {
      $set: {
        encryptedAccessToken: encrypted,
        accountId: params.accountId ?? config.instagramAccountId ?? "",
        tokenType: params.tokenType ?? "instagram_user",
        status: computeTokenStatus(expiresAt, "active"),
        expiresAt,
        lastRefreshedAt: now,
        lastError: null,
      },
    },
    { upsert: true, new: true }
  );
}

export async function getActiveInstagramAccessToken(): Promise<string | null> {
  const doc = await InstagramAppCredential.findOne({ key: "official" }).catch(() => null);
  if (doc?.encryptedAccessToken) {
    if (doc.status === "expired" || doc.status === "invalid") {
      return null;
    }
    if (doc.expiresAt && doc.expiresAt.getTime() <= Date.now()) {
      await InstagramAppCredential.updateOne(
        { key: "official" },
        { $set: { status: "expired", lastError: "Instagram access token expired. Reauthorization required." } }
      ).catch(() => {});
      return null;
    }
    try {
      return decryptSecret(doc.encryptedAccessToken);
    } catch {
      return config.instagramAccessToken || null;
    }
  }

  if (config.instagramAccessToken) {
    await saveInstagramAccessToken({
      accessToken: config.instagramAccessToken,
      accountId: config.instagramAccountId,
    }).catch(() => {});
    return config.instagramAccessToken;
  }

  return null;
}

export async function markInstagramTokenInvalid(reason: string) {
  await InstagramAppCredential.updateOne(
    { key: "official" },
    { $set: { status: "invalid", lastError: reason.slice(0, 500) } }
  ).catch(() => {});
}

export async function getInstagramTokenHealth(): Promise<{
  configured: boolean;
  tokenStatus: InstagramTokenStatus;
  expiresAt: string | null;
  lastRefreshedAt: string | null;
}> {
  const doc = await InstagramAppCredential.findOne({ key: "official" }).catch(() => null);
  if (doc?.encryptedAccessToken) {
    const tokenStatus = computeTokenStatus(doc.expiresAt, doc.status);
    return {
      configured: isInstagramWebhookConfigured() && tokenStatus !== "expired" && tokenStatus !== "invalid",
      tokenStatus,
      expiresAt: doc.expiresAt ? doc.expiresAt.toISOString() : null,
      lastRefreshedAt: doc.lastRefreshedAt ? doc.lastRefreshedAt.toISOString() : null,
    };
  }

  if (config.instagramAccessToken) {
    return {
      configured: isInstagramWebhookConfigured(),
      tokenStatus: "active",
      expiresAt: null,
      lastRefreshedAt: null,
    };
  }

  return {
    configured: false,
    tokenStatus: "unconfigured",
    expiresAt: null,
    lastRefreshedAt: null,
  };
}

export async function exchangeShortLivedInstagramToken(shortLivedToken: string): Promise<{
  expiresAt: string | null;
}> {
  if (!config.instagramAppSecret) {
    throw new Error("INSTAGRAM_APP_SECRET is required to exchange an Instagram token.");
  }

  const url = new URL(`${config.instagramGraphBaseUrl}/access_token`);
  url.searchParams.set("grant_type", "ig_exchange_token");
  url.searchParams.set("client_secret", config.instagramAppSecret);
  url.searchParams.set("access_token", shortLivedToken);

  const response = await fetch(url.toString(), { method: "GET" });
  const body = await response.json().catch(() => ({})) as {
    access_token?: string;
    expires_in?: number;
    error?: { message?: string };
  };

  if (!response.ok || !body.access_token) {
    throw new Error(body.error?.message || `Meta token exchange failed (${response.status}).`);
  }

  const expiresIn = body.expires_in ?? DEFAULT_LONG_LIVED_TTL_SEC;
  await saveInstagramAccessToken({
    accessToken: body.access_token,
    expiresInSeconds: expiresIn,
    accountId: config.instagramAccountId,
    tokenType: "instagram_user",
  });

  return { expiresAt: new Date(Date.now() + expiresIn * 1000).toISOString() };
}

export async function refreshInstagramAccessToken(force = false): Promise<{
  refreshed: boolean;
  reason?: string;
}> {
  const doc = await InstagramAppCredential.findOne({ key: "official" }).catch(() => null);
  const currentToken = doc?.encryptedAccessToken
    ? (() => {
        try {
          return decryptSecret(doc.encryptedAccessToken);
        } catch {
          return null;
        }
      })()
    : config.instagramAccessToken || null;

  if (!currentToken) {
    return { refreshed: false, reason: "unconfigured" };
  }

  if (doc?.expiresAt && doc.expiresAt.getTime() <= Date.now()) {
    await InstagramAppCredential.updateOne(
      { key: "official" },
      { $set: { status: "expired", lastError: "Token already expired; manual reauthorization required." } }
    ).catch(() => {});
    return { refreshed: false, reason: "expired" };
  }

  if (!force && doc) {
    const ageMs = doc.lastRefreshedAt ? Date.now() - doc.lastRefreshedAt.getTime() : TOKEN_REFRESH_MIN_AGE_MS;
    if (ageMs < TOKEN_REFRESH_MIN_AGE_MS) {
      return { refreshed: false, reason: "too_recent" };
    }
    if (doc.expiresAt && doc.expiresAt.getTime() - Date.now() > TOKEN_EXPIRING_SOON_MS) {
      return { refreshed: false, reason: "not_expiring_soon" };
    }
  }

  const url = new URL(`${config.instagramGraphBaseUrl}/refresh_access_token`);
  url.searchParams.set("grant_type", "ig_refresh_token");
  url.searchParams.set("access_token", currentToken);

  const response = await fetch(url.toString(), { method: "GET" });
  const body = await response.json().catch(() => ({})) as {
    access_token?: string;
    expires_in?: number;
    error?: { message?: string; code?: number };
  };

  if (!response.ok || !body.access_token) {
    const errMsg = body.error?.message || `Meta token refresh failed (${response.status}).`;
    if (response.status === 400 || response.status === 401 || body.error?.code === 190) {
      await markInstagramTokenInvalid(errMsg);
    }
    return { refreshed: false, reason: errMsg };
  }

  await saveInstagramAccessToken({
    accessToken: body.access_token,
    expiresInSeconds: body.expires_in ?? DEFAULT_LONG_LIVED_TTL_SEC,
    accountId: doc?.accountId || config.instagramAccountId,
    tokenType: (doc?.tokenType as "instagram_user" | "page") ?? "instagram_user",
  });

  return { refreshed: true };
}
