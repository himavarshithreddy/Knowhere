import crypto from "node:crypto";
import { extractPairingCodeFromText } from "./instagramLinking.js";

export type InstagramEventKind = "message" | "echo" | "read" | "reaction" | "delivery" | "other";

export type InstagramMessageClassification =
  | "pairing_code"
  | "text"
  | "reel"
  | "post"
  | "media_image"
  | "media_video"
  | "unsupported"
  | "non_content";

export type NormalizedInstagramItemKind =
  | "reel"
  | "post"
  | "media_image"
  | "media_video"
  | "unsupported";

export interface NormalizedInstagramItem {
  itemIndex: number;
  kind: NormalizedInstagramItemKind;
  supported: boolean;
  supportedMediaAttachment: boolean;
  mediaId: string | null;
  title: string | null;
  caption: string | null;
  suppliedUrl: string | null;
  canonicalUrl: string | null;
  rawType: string;
  attachmentMetadata?: Record<string, unknown>;
}

export interface ParsedInstagramEvent {
  eventKey: string;
  mid: string;
  igsid: string;
  recipientId: string;
  eventKind: InstagramEventKind;
  classification: InstagramMessageClassification;
  pairingCode: string | null;
  messageText: string | null;
  normalizedItems: NormalizedInstagramItem[];
  receivedAt: Date;
  rawPayload: Record<string, unknown>;
}

function isCanonicalInstagramPermalink(rawUrl?: string | null): boolean {
  if (!rawUrl || typeof rawUrl !== "string") return false;
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.replace(/^www\./, "").toLowerCase();
    if (host !== "instagram.com") return false;
    return /^\/(reel|reels|p)\/[A-Za-z0-9_-]+/i.test(parsed.pathname);
  } catch {
    return false;
  }
}

export function normalizeCanonicalInstagramUrl(rawUrl?: string | null): string | null {
  if (!isCanonicalInstagramPermalink(rawUrl)) return null;
  const parsed = new URL(rawUrl!.trim());
  const match = parsed.pathname.match(/^\/(reel|reels|p)\/([A-Za-z0-9_-]+)/i);
  if (!match) return null;
  const segment = match[1].toLowerCase() === "reels" ? "reel" : match[1].toLowerCase();
  return `https://www.instagram.com/${segment}/${match[2]}/`;
}

function extractCanonicalInstagramUrlsFromText(text?: string | null): Array<{ url: string; kind: "reel" | "post" }> {
  if (!text) return [];
  const regex = /https?:\/\/(?:www\.)?instagram\.com\/(?:reel|reels|p)\/[A-Za-z0-9_-]+[^\s]*/gi;
  const matches = text.match(regex) ?? [];
  const results: Array<{ url: string; kind: "reel" | "post" }> = [];
  const seen = new Set<string>();
  for (const m of matches) {
    const cleaned = m.replace(/[),.!?;:]+$/, "");
    const canonical = normalizeCanonicalInstagramUrl(cleaned);
    if (!canonical || seen.has(canonical)) continue;
    seen.add(canonical);
    const kind = /\/reel\//i.test(canonical) ? "reel" : "post";
    results.push({ url: canonical, kind });
  }
  return results;
}

function firstNonEmptyString(...candidates: unknown[]): string | null {
  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) {
      return candidate.trim();
    }
    if (typeof candidate === "number" && Number.isFinite(candidate)) {
      return String(candidate);
    }
  }
  return null;
}

function normalizeAttachment(att: any, index: number, messageText: string | null): NormalizedInstagramItem {
  const rawType = typeof att?.type === "string" ? att.type.trim().toLowerCase() : "unknown";
  const payload = (att?.payload && typeof att.payload === "object" ? att.payload : {}) as Record<string, any>;

  const mediaId = firstNonEmptyString(
    payload.ig_post_media_id,
    payload.reel_video_id,
    payload.media_id,
    payload.id
  );
  const suppliedUrl = firstNonEmptyString(payload.url, payload.target_url);
  const canonicalUrl = normalizeCanonicalInstagramUrl(suppliedUrl);
  const title = firstNonEmptyString(payload.title, payload.name);
  const caption = firstNonEmptyString(payload.caption, payload.description, payload.title, messageText);

  const attachmentMetadata: Record<string, unknown> = {
    rawType,
    ...(payload.sticker_id ? { stickerId: payload.sticker_id } : {}),
    ...(payload.reel_video_id ? { reelVideoId: String(payload.reel_video_id) } : {}),
    ...(payload.ig_post_media_id ? { igPostMediaId: String(payload.ig_post_media_id) } : {}),
    ...(payload.product ? { hasProduct: true } : {}),
  };

  if (rawType === "ig_reel" || rawType === "reel") {
    return {
      itemIndex: index,
      kind: "reel",
      supported: true,
      supportedMediaAttachment: true,
      mediaId,
      title,
      caption,
      suppliedUrl,
      canonicalUrl,
      rawType,
      attachmentMetadata,
    };
  }

  if (rawType === "ig_post" || rawType === "share") {
    const isReelShare =
      Boolean(payload.reel_video_id) ||
      (canonicalUrl ? /\/reel\//i.test(canonicalUrl) : false) ||
      (suppliedUrl ? /\/reels?\//i.test(suppliedUrl) : false);

    return {
      itemIndex: index,
      kind: isReelShare ? "reel" : "post",
      supported: true,
      supportedMediaAttachment: true,
      mediaId,
      title,
      caption,
      suppliedUrl,
      canonicalUrl,
      rawType,
      attachmentMetadata,
    };
  }

  // Direct media attachments in DM — explicitly NOT assumed to be Reels or IG posts
  if (rawType === "image") {
    return {
      itemIndex: index,
      kind: "media_image",
      supported: false,
      supportedMediaAttachment: true,
      mediaId,
      title,
      caption,
      suppliedUrl,
      canonicalUrl: null,
      rawType,
      attachmentMetadata,
    };
  }

  if (rawType === "video") {
    return {
      itemIndex: index,
      kind: "media_video",
      supported: false,
      supportedMediaAttachment: true,
      mediaId,
      title,
      caption,
      suppliedUrl,
      canonicalUrl: null,
      rawType,
      attachmentMetadata,
    };
  }

  return {
    itemIndex: index,
    kind: "unsupported",
    supported: false,
    supportedMediaAttachment: false,
    mediaId,
    title,
    caption,
    suppliedUrl,
    canonicalUrl: null,
    rawType,
    attachmentMetadata,
  };
}

function deterministicEventKey(prefix: string, event: unknown): string {
  const hash = crypto.createHash("sha256").update(JSON.stringify(event)).digest("hex").slice(0, 24);
  return `${prefix}:${hash}`;
}

function resolveTimestamp(ts: unknown): Date {
  if (typeof ts === "number" && Number.isFinite(ts)) {
    return new Date(ts > 1e12 ? ts : ts * 1000);
  }
  if (typeof ts === "string" && ts.trim()) {
    const parsed = Number(ts);
    if (Number.isFinite(parsed)) {
      return new Date(parsed > 1e12 ? parsed : parsed * 1000);
    }
    const d = new Date(ts);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return new Date();
}

export function parseInstagramWebhookPayload(body: any): ParsedInstagramEvent[] {
  if (!body || body.object !== "instagram" || !Array.isArray(body.entry)) {
    return [];
  }

  const parsed: ParsedInstagramEvent[] = [];

  for (const entry of body.entry) {
    const entryRecipientId = firstNonEmptyString(entry?.id) ?? "";
    const messaging = Array.isArray(entry?.messaging) ? entry.messaging : [];

    for (const event of messaging) {
      if (!event || typeof event !== "object") continue;

      const senderId = firstNonEmptyString(event?.sender?.id);
      const recipientId = firstNonEmptyString(event?.recipient?.id) ?? entryRecipientId;
      const receivedAt = resolveTimestamp(event?.timestamp ?? entry?.time);

      if (!senderId) continue;

      if (event.read) {
        parsed.push({
          eventKey: deterministicEventKey("read", { senderId, recipientId, read: event.read }),
          mid: "",
          igsid: senderId,
          recipientId,
          eventKind: "read",
          classification: "non_content",
          pairingCode: null,
          messageText: null,
          normalizedItems: [],
          receivedAt,
          rawPayload: event,
        });
        continue;
      }

      if (event.reaction) {
        parsed.push({
          eventKey: deterministicEventKey("reaction", { senderId, reaction: event.reaction }),
          mid: firstNonEmptyString(event.reaction?.mid) ?? "",
          igsid: senderId,
          recipientId,
          eventKind: "reaction",
          classification: "non_content",
          pairingCode: null,
          messageText: null,
          normalizedItems: [],
          receivedAt,
          rawPayload: event,
        });
        continue;
      }

      if (event.delivery) {
        parsed.push({
          eventKey: deterministicEventKey("delivery", { senderId, delivery: event.delivery }),
          mid: "",
          igsid: senderId,
          recipientId,
          eventKind: "delivery",
          classification: "non_content",
          pairingCode: null,
          messageText: null,
          normalizedItems: [],
          receivedAt,
          rawPayload: event,
        });
        continue;
      }

      if (event.postback || !event.message) {
        parsed.push({
          eventKey: deterministicEventKey("other", { senderId, timestamp: event.timestamp, postback: event.postback }),
          mid: "",
          igsid: senderId,
          recipientId,
          eventKind: "other",
          classification: "non_content",
          pairingCode: null,
          messageText: null,
          normalizedItems: [],
          receivedAt,
          rawPayload: event,
        });
        continue;
      }

      const msg = event.message;
      const mid = firstNonEmptyString(msg.mid) ?? deterministicEventKey("midless", event);

      if (msg.is_echo === true) {
        parsed.push({
          eventKey: `echo:${mid}`,
          mid,
          igsid: senderId,
          recipientId,
          eventKind: "echo",
          classification: "non_content",
          pairingCode: null,
          messageText: null,
          normalizedItems: [],
          receivedAt,
          rawPayload: event,
        });
        continue;
      }

      if (msg.is_deleted === true) {
        parsed.push({
          eventKey: `deleted:${mid}`,
          mid,
          igsid: senderId,
          recipientId,
          eventKind: "other",
          classification: "non_content",
          pairingCode: null,
          messageText: null,
          normalizedItems: [],
          receivedAt,
          rawPayload: event,
        });
        continue;
      }

      const messageText = firstNonEmptyString(msg.text);

      if (msg.is_unsupported === true) {
        parsed.push({
          eventKey: `mid:${mid}`,
          mid,
          igsid: senderId,
          recipientId,
          eventKind: "message",
          classification: "unsupported",
          pairingCode: null,
          messageText,
          normalizedItems: [{
            itemIndex: 0,
            kind: "unsupported",
            supported: false,
            supportedMediaAttachment: false,
            mediaId: null,
            title: null,
            caption: messageText,
            suppliedUrl: null,
            canonicalUrl: null,
            rawType: "is_unsupported",
          }],
          receivedAt,
          rawPayload: event,
        });
        continue;
      }

      const rawAttachments = Array.isArray(msg.attachments) ? msg.attachments : [];
      if (rawAttachments.length > 0) {
        const normalizedItems = rawAttachments.map((att: any, idx: number) =>
          normalizeAttachment(att, idx, messageText)
        );

        let classification: InstagramMessageClassification = "unsupported";
        if (normalizedItems.some((item: NormalizedInstagramItem) => item.kind === "reel")) {
          classification = "reel";
        } else if (normalizedItems.some((item: NormalizedInstagramItem) => item.kind === "post")) {
          classification = "post";
        } else if (normalizedItems.some((item: NormalizedInstagramItem) => item.kind === "media_image")) {
          classification = "media_image";
        } else if (normalizedItems.some((item: NormalizedInstagramItem) => item.kind === "media_video")) {
          classification = "media_video";
        }

        parsed.push({
          eventKey: `mid:${mid}`,
          mid,
          igsid: senderId,
          recipientId,
          eventKind: "message",
          classification,
          pairingCode: null,
          messageText,
          normalizedItems,
          receivedAt,
          rawPayload: event,
        });
        continue;
      }

      // Check for pairing code in text
      const pairingCode = extractPairingCodeFromText(messageText);
      if (pairingCode) {
        parsed.push({
          eventKey: `mid:${mid}`,
          mid,
          igsid: senderId,
          recipientId,
          eventKind: "message",
          classification: "pairing_code",
          pairingCode,
          messageText,
          normalizedItems: [],
          receivedAt,
          rawPayload: event,
        });
        continue;
      }

      // Check for standalone canonical Instagram Reel/Post URLs shared as text
      const textLinks = extractCanonicalInstagramUrlsFromText(messageText);
      if (textLinks.length > 0) {
        const normalizedItems: NormalizedInstagramItem[] = textLinks.map((link, idx) => ({
          itemIndex: idx,
          kind: link.kind,
          supported: true,
          supportedMediaAttachment: false,
          mediaId: null,
          title: null,
          caption: messageText,
          suppliedUrl: link.url,
          canonicalUrl: link.url,
          rawType: "text_url",
        }));
        const classification: InstagramMessageClassification =
          normalizedItems.some((i) => i.kind === "reel") ? "reel" : "post";

        parsed.push({
          eventKey: `mid:${mid}`,
          mid,
          igsid: senderId,
          recipientId,
          eventKind: "message",
          classification,
          pairingCode: null,
          messageText,
          normalizedItems,
          receivedAt,
          rawPayload: event,
        });
        continue;
      }

      // Ordinary text message
      parsed.push({
        eventKey: `mid:${mid}`,
        mid,
        igsid: senderId,
        recipientId,
        eventKind: "message",
        classification: "text",
        pairingCode: null,
        messageText,
        normalizedItems: [],
        receivedAt,
        rawPayload: event,
      });
    }
  }

  return parsed;
}
