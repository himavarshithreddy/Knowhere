import cron from "node-cron";
import { config } from "../config.js";
import { Resource } from "../models/index.js";
import { generateResourceEmbedding } from "../services/embedding.js";

/**
 * Self-heals resources whose initial embedding generation failed or was skipped
 * (e.g., transient OpenRouter 429s, file uploads, or seeded/imported items).
 */
export async function runEmbeddingBackfillBatch(limit = 5): Promise<number> {
  if (!config.openRouterKey) return 0;

  const missing = await Resource.find({
    deletedAt: null,
    $or: [
      { embedding: null },
      { embedding: { $exists: false } },
      { embedding: { $size: 0 } },
    ],
  })
    .sort({ createdAt: -1 })
    .limit(limit);

  let updated = 0;
  for (const resource of missing) {
    try {
      const embedding = await generateResourceEmbedding(resource);
      if (embedding && embedding.length > 0) {
        await Resource.updateOne({ _id: resource._id }, { $set: { embedding } });
        updated++;
      }
    } catch (err) {
      console.warn(`[EmbeddingBackfill] Failed for ${resource._id}:`, err);
    }
  }
  return updated;
}

export const startEmbeddingBackfillJob = () => {
  if (!config.openRouterKey) return;

  // Initial gentle pass shortly after startup
  setTimeout(() => {
    void runEmbeddingBackfillBatch(10).catch((err) =>
      console.warn("[EmbeddingBackfill] Startup batch error:", err)
    );
  }, 15_000);

  // Ongoing self-healing sweep every 15 minutes
  cron.schedule("*/15 * * * *", async () => {
    try {
      await runEmbeddingBackfillBatch(5);
    } catch (err) {
      console.error("[EmbeddingBackfill] Cron error:", err);
    }
  });
};
