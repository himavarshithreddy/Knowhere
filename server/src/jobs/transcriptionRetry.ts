import cron from "node-cron";
import { Resource } from "../models/index.js";
import {
  enqueueResourceTranscription,
  MAX_TRANSCRIPTION_ATTEMPTS,
} from "../services/transcription.js";

/**
 * Gently retries pending video/Reel transcriptions after exponential backoff
 * (15m -> 1h -> 4h -> 12h -> 24h) without hammering external APIs.
 */
export const startTranscriptionRetryJob = () => {
  cron.schedule("*/10 * * * *", async () => {
    try {
      const now = new Date();
      const due = await Resource.find({
        transcriptionStatus: "pending",
        transcriptionAttempts: { $lt: MAX_TRANSCRIPTION_ATTEMPTS },
        transcriptionNextRetryAt: { $lte: now },
        deletedAt: null,
      })
        .sort({ transcriptionNextRetryAt: 1 })
        .limit(3)
        .select("_id");

      for (const doc of due) {
        enqueueResourceTranscription(doc._id.toString());
      }
    } catch (err) {
      console.error("[TranscriptionRetryJob] Error:", err);
    }
  });
};
