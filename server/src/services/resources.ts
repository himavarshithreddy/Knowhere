import type { ExtractedMetadata, IntentType, ResourceSource } from "@knowhere/shared";
import { InteractionEvent, Resource, User, type ResourceDoc } from "../models/index.js";
import { classifyResource } from "./classifier.js";
import { generateResourceEmbedding } from "./embedding.js";
import { enqueueResourceTranscription, isTranscribableUrl } from "./transcription.js";

export interface CreateAndEnrichResourceInput {
  userId: string;
  type: "link" | "note" | "image" | "pdf";
  title?: string;
  description?: string;
  categoryId: string;
  url?: string;
  noteBody?: string;
  metadata?: ExtractedMetadata;
  source?: ResourceSource;
  locked?: boolean;
  intentType?: IntentType | string;
  remindAt?: string | Date | null;
  updateLastCategory?: boolean;
}

export async function createAndEnrichResource(input: CreateAndEnrichResourceInput): Promise<ResourceDoc> {
  const resolvedTitle = String(input.title ?? input.metadata?.title ?? "").trim();
  const resolvedDesc = String(input.description ?? "").trim();
  const normalizedIntent: IntentType =
    input.intentType && ["mission", "knowledge", "unclassified"].includes(input.intentType)
      ? (input.intentType as IntentType)
      : "unclassified";

  const resource = await Resource.create({
    userId: input.userId,
    ownerId: input.userId,
    type: input.type,
    title: resolvedTitle,
    description: resolvedDesc,
    categoryId: input.categoryId,
    url: input.url ?? undefined,
    noteBody: input.noteBody ?? undefined,
    metadata: input.metadata ?? undefined,
    source: input.source ?? undefined,
    favorite: false,
    archived: false,
    locked: input.locked === true,
    intentType: normalizedIntent,
    actionStatus: "saved",
    tags: [],
    targetDate: null,
    remindAt: input.remindAt ? new Date(input.remindAt) : null,
    deletedAt: null,
  });

  InteractionEvent.create({ userId: input.userId, resourceId: resource._id, type: "save" }).catch(console.error);

  if (input.updateLastCategory !== false) {
    await User.updateOne(
      { uid: input.userId },
      { $set: { "preferences.lastCategoryId": input.categoryId } }
    );
  }

  // Start classification, embedding, and transcription asynchronously
  (async () => {
    try {
      const classification = await classifyResource(resolvedTitle, resolvedDesc, input.url, input.metadata);
      const updatePayload: Record<string, unknown> = {
        tags: classification.tags,
        ...(classification.aiDescription ? { aiDescription: classification.aiDescription } : {}),
      };

      if (!resolvedDesc && classification.aiDescription) {
        updatePayload.description = classification.aiDescription;
      }

      if (!input.intentType || input.intentType === "unclassified") {
        updatePayload.intentType = classification.intentType;
      }

      await Resource.updateOne({ _id: resource._id }, { $set: updatePayload });

      const updatedResource = await Resource.findById(resource._id);
      if (updatedResource) {
        const embedding = await generateResourceEmbedding(updatedResource);
        if (embedding) {
          await Resource.updateOne({ _id: resource._id }, { $set: { embedding } });
        }
      }

      if (input.type === "link" && input.url && isTranscribableUrl(input.url)) {
        await Resource.updateOne(
          { _id: resource._id },
          { $set: { transcriptionStatus: "pending", transcriptionNextRetryAt: new Date() } }
        );
        enqueueResourceTranscription(resource._id.toString());
      }
    } catch (err) {
      console.error("Background classification or embedding failed:", err);
    }
  })();

  return resource;
}
