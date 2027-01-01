import PQueue from "p-queue";
import {
  InstagramAccountLink,
  InstagramInboundEvent,
  type InstagramAccountLinkDoc,
  type InstagramInboundEventDoc,
} from "../models/Instagram.js";
import { sendInstagramTextMessage } from "./instagramClient.js";
import { extractPairingCodeFromText, redeemPairingCode } from "./instagramLinking.js";
import { parseInstagramWebhookPayload } from "./instagramParser.js";

const processingQueue = new PQueue({ concurrency: 3 });

const RETRY_BACKOFF_MS = [
  30 * 1000,         // Attempt 1 -> 30s
  2 * 60 * 1000,     // Attempt 2 -> 2m
  10 * 60 * 1000,    // Attempt 3 -> 10m
  30 * 60 * 1000,    // Attempt 4 -> 30m
  2 * 60 * 60 * 1000 // Attempt 5 -> 2h
];

export type ContentSaveOutcome = {
  status: "saved" | "duplicate" | "skipped" | "unsupported";
  resourceIds: string[];
  replyText: string;
};

export type InstagramContentSaveHandler = (params: {
  event: InstagramInboundEventDoc;
  link: InstagramAccountLinkDoc;
}) => Promise<ContentSaveOutcome>;

let registeredContentSaveHandler: InstagramContentSaveHandler | null = null;

export function setInstagramContentSaveHandler(handler: InstagramContentSaveHandler | null) {
  registeredContentSaveHandler = handler;
}

export async function ingestWebhookPayload(payload: any): Promise<{
  receivedCount: number;
  queuedCount: number;
  duplicateCount: number;
}> {
  const parsedEvents = parseInstagramWebhookPayload(payload);
  let queuedCount = 0;
  let duplicateCount = 0;

  for (const parsed of parsedEvents) {
    const isNonContent = parsed.classification === "non_content";
    try {
      const created = await InstagramInboundEvent.create({
        eventKey: parsed.eventKey,
        mid: parsed.mid,
        igsid: parsed.igsid,
        recipientId: parsed.recipientId,
        userId: null,
        eventKind: parsed.eventKind,
        classification: parsed.classification,
        messageText: parsed.messageText,
        normalizedItems: parsed.normalizedItems,
        rawPayload: parsed.rawPayload,
        status: isNonContent ? "skipped" : "queued",
        receivedAt: parsed.receivedAt,
        processedAt: isNonContent ? new Date() : null,
      });

      if (!isNonContent) {
        queuedCount++;
        enqueueInboundEvent(created._id.toString());
      }
    } catch (err: any) {
      if (err?.code === 11000) {
        duplicateCount++;
        continue;
      }
      throw err;
    }
  }

  return {
    receivedCount: parsedEvents.length,
    queuedCount,
    duplicateCount,
  };
}

export function enqueueInboundEvent(eventId: string): void {
  processingQueue.add(async () => {
    await processInboundEvent(eventId);
  }).catch((err) => {
    console.error(`[InstagramProcessor] Queue error for event ${eventId}:`, err);
  });
}

async function sendReplyAndTrack(
  eventId: string,
  igsid: string,
  replyText: string,
  lastInteractionAt: Date
): Promise<void> {
  const res = await sendInstagramTextMessage(igsid, replyText, { lastInteractionAt });
  if (res.sent) {
    await InstagramInboundEvent.updateOne(
      { _id: eventId },
      { $set: { replyStatus: "sent", replyError: null } }
    );
    return;
  }

  if (res.status === "skipped_window") {
    await InstagramInboundEvent.updateOne(
      { _id: eventId },
      { $set: { replyStatus: "skipped_window", replyError: res.error ?? null } }
    );
    return;
  }

  await InstagramInboundEvent.updateOne(
    { _id: eventId },
    { $set: { replyStatus: "failed", replyError: res.error ?? "Reply failed." } }
  );
}

export async function processInboundEvent(eventId: string): Promise<void> {
  const event = await InstagramInboundEvent.findOneAndUpdate(
    {
      _id: eventId,
      status: { $in: ["received", "queued", "failed"] },
    },
    { $set: { status: "processing", lastError: null } },
    { new: true }
  );

  if (!event) return;

  const now = new Date();
  const interactionAt = event.receivedAt ?? now;

  try {
    if (event.classification === "non_content") {
      await InstagramInboundEvent.updateOne(
        { _id: event._id },
        { $set: { status: "skipped", processedAt: now } }
      );
      return;
    }

    if (event.classification === "pairing_code") {
      const code = extractPairingCodeFromText(event.messageText) ?? "";
      const outcome = await redeemPairingCode(event.igsid, code);
      await InstagramInboundEvent.updateOne(
        { _id: event._id },
        {
          $set: {
            userId: outcome.ok ? outcome.userId : null,
            status: outcome.ok ? "processed" : "skipped",
            lastError: outcome.ok ? null : outcome.reason,
            processedAt: now,
          },
        }
      );
      await sendReplyAndTrack(event._id.toString(), event.igsid, outcome.replyText, interactionAt);
      return;
    }

    const link = await InstagramAccountLink.findOne({ igsid: event.igsid });
    if (!link) {
      await InstagramInboundEvent.updateOne(
        { _id: event._id },
        { $set: { status: "unlinked", processedAt: now } }
      );
      await sendReplyAndTrack(
        event._id.toString(),
        event.igsid,
        "Your Instagram account isn't connected to Knowhere yet. Open Knowhere Settings -> Integrations -> Instagram to generate a pairing code and send it here.",
        interactionAt
      );
      return;
    }

    link.lastInteractionAt = interactionAt;
    await link.save().catch(() => {});

    await InstagramInboundEvent.updateOne(
      { _id: event._id },
      { $set: { userId: link.userId } }
    );

    if (event.classification === "text") {
      await InstagramInboundEvent.updateOne(
        { _id: event._id },
        { $set: { status: "processed", processedAt: now } }
      );
      await sendReplyAndTrack(
        event._id.toString(),
        event.igsid,
        "Message received! Share an Instagram Reel or post with me to save it to your Knowhere library.",
        interactionAt
      );
      return;
    }

    if (
      event.classification === "unsupported" ||
      event.classification === "media_image" ||
      event.classification === "media_video"
    ) {
      await InstagramInboundEvent.updateOne(
        { _id: event._id },
        { $set: { status: "unsupported", processedAt: now } }
      );
      await sendReplyAndTrack(
        event._id.toString(),
        event.igsid,
        "I received your content, but this type isn't supported yet.",
        interactionAt
      );
      return;
    }

    // Supported content (reel / post)
    if (registeredContentSaveHandler) {
      const outcome = await registeredContentSaveHandler({ event, link });
      await InstagramInboundEvent.updateOne(
        { _id: event._id },
        {
          $set: {
            userId: link.userId,
            status: outcome.status,
            resourceIds: outcome.resourceIds,
            lastError: null,
            nextRetryAt: null,
            processedAt: now,
          },
        }
      );
      await sendReplyAndTrack(event._id.toString(), event.igsid, outcome.replyText, interactionAt);
      return;
    }

    // Phase 2 standalone fallback before Phase 3 library handler is attached
    await InstagramInboundEvent.updateOne(
      { _id: event._id },
      { $set: { userId: link.userId, status: "processed", processedAt: now } }
    );
    await sendReplyAndTrack(
      event._id.toString(),
      event.igsid,
      "Received your shared Instagram content.",
      interactionAt
    );
  } catch (err: any) {
    const attempts = (event.attempts ?? 0) + 1;
    const maxAttempts = event.maxAttempts ?? 5;
    const isDeadLetter = attempts >= maxAttempts;
    const backoffMs = RETRY_BACKOFF_MS[Math.min(attempts - 1, RETRY_BACKOFF_MS.length - 1)];
    const nextRetryAt = isDeadLetter ? null : new Date(Date.now() + backoffMs);
    const errMsg = String(err?.message || err).slice(0, 500);

    await InstagramInboundEvent.updateOne(
      { _id: event._id },
      {
        $set: {
          status: isDeadLetter ? "dead_letter" : "failed",
          attempts,
          nextRetryAt,
          lastError: errMsg,
        },
      }
    );

    if (attempts === 1) {
      await sendReplyAndTrack(
        event._id.toString(),
        event.igsid,
        "I received your content, but couldn't save it right now. I'll retry processing it.",
        interactionAt
      ).catch(() => {});
    }
  }
}

export async function retryDueInstagramEvents(): Promise<number> {
  const now = new Date();
  const staleCutoff = new Date(now.getTime() - 5 * 60 * 1000);

  const due = await InstagramInboundEvent.find({
    $or: [
      { status: "failed", nextRetryAt: { $lte: now } },
      { status: { $in: ["queued", "processing"] }, updatedAt: { $lte: staleCutoff } },
    ],
  })
    .sort({ receivedAt: 1 })
    .limit(10)
    .select("_id status");

  for (const doc of due) {
    if (doc.status === "processing") {
      await InstagramInboundEvent.updateOne(
        { _id: doc._id },
        { $set: { status: "failed" } }
      );
    }
    enqueueInboundEvent(doc._id.toString());
  }

  return due.length;
}

export async function retryInstagramEventForUser(
  eventId: string,
  userId: string
): Promise<{ ok: boolean; status: string }> {
  const event = await InstagramInboundEvent.findOne({ _id: eventId, userId });
  if (!event) {
    const err = new Error("Instagram activity item not found.");
    (err as any).statusCode = 404;
    throw err;
  }

  if (!["failed", "dead_letter", "skipped"].includes(event.status)) {
    const err = new Error("Only failed or skipped items can be retried.");
    (err as any).statusCode = 400;
    throw err;
  }

  await InstagramInboundEvent.updateOne(
    { _id: event._id },
    { $set: { status: "queued", nextRetryAt: null, lastError: null, attempts: 0 } }
  );
  enqueueInboundEvent(event._id.toString());
  return { ok: true, status: "queued" };
}
