import crypto from "node:crypto";
import { config } from "../config.js";
import { getActiveInstagramAccessToken, markInstagramTokenInvalid } from "./instagramToken.js";

const MESSAGING_WINDOW_MS = 24 * 60 * 60 * 1000;
const API_TIMEOUT_MS = 10_000;

export interface InstagramUserProfile {
  igsid: string;
  username: string | null;
  displayName: string | null;
  profilePicUrl: string | null;
}

export interface SendMessageResult {
  sent: boolean;
  messageId?: string;
  status: "sent" | "failed" | "skipped_window" | "unconfigured";
  transient?: boolean;
  error?: string;
}

export function verifyMetaWebhookSignature(rawBody: Buffer | undefined, signatureHeader?: string): boolean {
  if (!config.instagramAppSecret || !rawBody || !signatureHeader) {
    return false;
  }
  const trimmed = signatureHeader.trim();
  if (!trimmed.startsWith("sha256=")) {
    return false;
  }
  const expected = `sha256=${crypto.createHmac("sha256", config.instagramAppSecret).update(rawBody).digest("hex")}`;
  const actualBuf = Buffer.from(trimmed, "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function verifyMetaWebhookChallenge(params: {
  mode?: unknown;
  verifyToken?: unknown;
  challenge?: unknown;
}): { valid: boolean; challenge?: string } {
  if (
    params.mode !== "subscribe" ||
    typeof params.verifyToken !== "string" ||
    typeof params.challenge !== "string" ||
    !config.instagramWebhookVerifyToken
  ) {
    return { valid: false };
  }
  const providedBuf = Buffer.from(params.verifyToken, "utf8");
  const expectedBuf = Buffer.from(config.instagramWebhookVerifyToken, "utf8");
  if (providedBuf.length !== expectedBuf.length) {
    return { valid: false };
  }
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return { valid: false };
  }
  return { valid: true, challenge: params.challenge };
}

export function isWithinMessagingWindow(lastInteractionAt?: Date | string | null): boolean {
  if (!lastInteractionAt) return true;
  const ts = lastInteractionAt instanceof Date ? lastInteractionAt.getTime() : new Date(lastInteractionAt).getTime();
  if (Number.isNaN(ts)) return false;
  return Date.now() - ts <= MESSAGING_WINDOW_MS;
}

export async function sendInstagramTextMessage(
  recipientIgsid: string,
  text: string,
  options?: { lastInteractionAt?: Date | string | null }
): Promise<SendMessageResult> {
  if (!isWithinMessagingWindow(options?.lastInteractionAt)) {
    return {
      sent: false,
      status: "skipped_window",
      transient: false,
      error: "24-hour Instagram messaging window has elapsed.",
    };
  }

  const accessToken = await getActiveInstagramAccessToken();
  if (!accessToken) {
    return {
      sent: false,
      status: "unconfigured",
      transient: false,
      error: "Instagram access token is not configured or has expired.",
    };
  }

  const accountSegment = config.instagramAccountId?.trim() || "me";
  const endpoint = `${config.instagramGraphBaseUrl}/${config.instagramGraphVersion}/${encodeURIComponent(accountSegment)}/messages`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        recipient: { id: recipientIgsid },
        message: { text: text.slice(0, 1000) },
      }),
    });

    const data = await response.json().catch(() => ({})) as {
      message_id?: string;
      error?: { message?: string; code?: number; error_subcode?: number };
    };

    if (response.ok) {
      return {
        sent: true,
        messageId: data.message_id,
        status: "sent",
      };
    }

    const code = data.error?.code;
    const subcode = data.error?.error_subcode;
    const errorMessage = data.error?.message || `Instagram Send API failed (${response.status}).`;

    if (code === 190) {
      await markInstagramTokenInvalid(errorMessage);
      return { sent: false, status: "failed", transient: false, error: errorMessage };
    }

    if (code === 10 || subcode === 2018278 || /outside.*allowed window/i.test(errorMessage)) {
      return { sent: false, status: "skipped_window", transient: false, error: errorMessage };
    }

    const transient = response.status >= 500 || response.status === 429 || code === 2 || code === 4 || code === 17;
    return {
      sent: false,
      status: "failed",
      transient,
      error: errorMessage,
    };
  } catch (err) {
    return {
      sent: false,
      status: "failed",
      transient: true,
      error: err instanceof Error ? err.message : "Network error sending Instagram message.",
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchInstagramUserProfile(igsid: string): Promise<InstagramUserProfile | null> {
  const accessToken = await getActiveInstagramAccessToken();
  if (!accessToken || !igsid) return null;

  const url = new URL(`${config.instagramGraphBaseUrl}/${config.instagramGraphVersion}/${encodeURIComponent(igsid)}`);
  url.searchParams.set("fields", "name,username,profile_pic");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

  try {
    const response = await fetch(url.toString(), {
      method: "GET",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
    if (!response.ok) return null;
    const data = await response.json().catch(() => ({})) as {
      id?: string;
      name?: string;
      username?: string;
      profile_pic?: string;
    };
    return {
      igsid: data.id || igsid,
      username: typeof data.username === "string" && data.username.trim() ? data.username.trim() : null,
      displayName: typeof data.name === "string" && data.name.trim() ? data.name.trim() : null,
      profilePicUrl: typeof data.profile_pic === "string" && data.profile_pic.trim() ? data.profile_pic.trim() : null,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
