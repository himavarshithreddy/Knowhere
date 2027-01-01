import type { InstagramActivityItem, InstagramPreferences } from "@knowhere/shared";
import { Category, Resource } from "../models/index.js";
import {
  InstagramAccountLink,
  InstagramInboundEvent,
  type InstagramAccountLinkDoc,
  type InstagramInboundEventDoc,
} from "../models/Instagram.js";
import { createAndEnrichResource } from "./resources.js";
import type { ContentSaveOutcome } from "./instagramProcessor.js";

function resolveUserPreferences(link: InstagramAccountLinkDoc): InstagramPreferences {
  const raw = (link.preferences ?? {}) as Partial<InstagramPreferences>;
  return {
    autoSave: raw.autoSave ?? true,
    saveReels: raw.saveReels ?? true,
    savePosts: raw.savePosts ?? true,
    defaultCategoryId: raw.defaultCategoryId ?? null,
  };
}

async function resolveTargetCategoryId(userId: string, preferredCategoryId: string | null): Promise<string> {
  if (preferredCategoryId) {
    const preferred = await Category.findOne({ userId, categoryId: preferredCategoryId });
    if (preferred) return preferred.categoryId;
  }
  const defaultCat = await Category.findOne({ userId, isDefault: true });
  return defaultCat?.categoryId || "general";
}

function deriveTitleAndDescription(item: any): { title: string; description: string } {
  const rawTitle = typeof item.title === "string" ? item.title.trim() : "";
  const rawCaption = typeof item.caption === "string" ? item.caption.trim() : "";

  const fallbackTitle = item.kind === "reel" ? "Instagram Reel" : "Instagram Post";
  const title = (rawTitle || rawCaption.split("\n")[0]?.trim() || fallbackTitle).slice(0, 500);

  let description = "";
  if (rawCaption && rawCaption !== title) {
    description = rawCaption.slice(0, 2000);
  } else if (rawTitle && rawCaption && rawTitle !== rawCaption) {
    description = rawCaption.slice(0, 2000);
  }

  return { title, description };
}

async function findExistingDuplicateResource(
  userId: string,
  mediaId: string | null,
  canonicalUrl: string | null
) {
  const orConditions: Record<string, unknown>[] = [];
  if (mediaId) {
    orConditions.push({ "source.mediaId": mediaId });
  }
  if (canonicalUrl) {
    orConditions.push({ url: canonicalUrl });
  }
  if (orConditions.length === 0) return null;

  return Resource.findOne({
    userId,
    deletedAt: null,
    $or: orConditions,
  });
}

export async function ingestInstagramEventToLibrary(params: {
  event: InstagramInboundEventDoc;
  link: InstagramAccountLinkDoc;
}): Promise<ContentSaveOutcome> {
  const { event, link } = params;
  const prefs = resolveUserPreferences(link);

  if (!prefs.autoSave) {
    return {
      status: "skipped",
      resourceIds: [],
      replyText: "Auto-saving from Instagram is paused in your Knowhere settings.",
    };
  }

  const items = Array.isArray(event.normalizedItems) ? event.normalizedItems : [];
  const savableItems = items.filter((item) => item.kind === "reel" || item.kind === "post");

  if (savableItems.length === 0) {
    return {
      status: "unsupported",
      resourceIds: [],
      replyText: "I received your content, but this type isn't supported yet.",
    };
  }

  const enabledItems = savableItems.filter((item) => {
    if (item.kind === "reel") return prefs.saveReels;
    if (item.kind === "post") return prefs.savePosts;
    return false;
  });

  if (enabledItems.length === 0) {
    const onlyReels = savableItems.every((i) => i.kind === "reel");
    return {
      status: "skipped",
      resourceIds: [],
      replyText: onlyReels
        ? "Reel saving is disabled in your Knowhere Instagram settings."
        : "Post saving is disabled in your Knowhere Instagram settings.",
    };
  }

  const categoryId = await resolveTargetCategoryId(link.userId, prefs.defaultCategoryId);
  const savedResourceIds: string[] = [];
  const duplicateResourceIds: string[] = [];

  for (const item of enabledItems) {
    const mediaId = item.mediaId ?? null;
    const canonicalUrl = item.canonicalUrl ?? null;

    const existing = await findExistingDuplicateResource(link.userId, mediaId, canonicalUrl);
    if (existing) {
      duplicateResourceIds.push(existing._id.toString());
      continue;
    }

    const { title, description } = deriveTitleAndDescription(item);
    const created = await createAndEnrichResource({
      userId: link.userId,
      type: "link",
      title,
      description,
      categoryId,
      url: canonicalUrl ?? undefined,
      metadata: {
        title,
        description: (item.caption || description || undefined)?.slice(0, 2000),
        caption: item.caption || undefined,
        siteName: "Instagram",
      },
      source: {
        platform: "instagram",
        ingestionMethod: "instagram_dm",
        contentType: item.kind as "reel" | "post",
        mediaId: mediaId ?? undefined,
        messageId: event.mid || undefined,
        senderIgsid: event.igsid,
        suppliedUrl: item.suppliedUrl ?? undefined,
        permalinkStatus: canonicalUrl ? "resolved" : "pending_resolution",
        receivedAt: (event.receivedAt ?? new Date()).toISOString(),
        attachmentMetadata: (item.attachmentMetadata as Record<string, unknown>) ?? undefined,
      },
      updateLastCategory: false,
    });

    savedResourceIds.push(created._id.toString());
  }

  const allResourceIds = [...savedResourceIds, ...duplicateResourceIds];

  if (savedResourceIds.length > 0 && duplicateResourceIds.length === 0) {
    return {
      status: "saved",
      resourceIds: allResourceIds,
      replyText:
        savedResourceIds.length === 1
          ? "Saved to your Knowhere library!"
          : `Saved ${savedResourceIds.length} items to your Knowhere library!`,
    };
  }

  if (savedResourceIds.length > 0 && duplicateResourceIds.length > 0) {
    return {
      status: "saved",
      resourceIds: allResourceIds,
      replyText: `Saved ${savedResourceIds.length} new item(s) to your Knowhere library (${duplicateResourceIds.length} already saved).`,
    };
  }

  return {
    status: "duplicate",
    resourceIds: duplicateResourceIds,
    replyText: "This content is already in your Knowhere library.",
  };
}

export async function updateInstagramPreferencesForUser(
  userId: string,
  patch: Partial<InstagramPreferences>
): Promise<InstagramPreferences> {
  const link = await InstagramAccountLink.findOne({ userId });
  if (!link) {
    const err = new Error("Connect an Instagram account before updating preferences.");
    (err as any).statusCode = 404;
    throw err;
  }

  const current = resolveUserPreferences(link);
  const next: InstagramPreferences = {
    autoSave: typeof patch.autoSave === "boolean" ? patch.autoSave : current.autoSave,
    saveReels: typeof patch.saveReels === "boolean" ? patch.saveReels : current.saveReels,
    savePosts: typeof patch.savePosts === "boolean" ? patch.savePosts : current.savePosts,
    defaultCategoryId: patch.defaultCategoryId === undefined ? current.defaultCategoryId : patch.defaultCategoryId,
  };

  if (next.defaultCategoryId) {
    const exists = await Category.findOne({ userId, categoryId: next.defaultCategoryId });
    if (!exists) {
      const err = new Error("Selected default cluster does not exist.");
      (err as any).statusCode = 400;
      throw err;
    }
  }

  link.preferences = next as any;
  await link.save();
  return next;
}

export async function getInstagramActivityForUser(userId: string, limit = 25): Promise<InstagramActivityItem[]> {
  const safeLimit = Math.max(1, Math.min(limit, 50));
  const docs = await InstagramInboundEvent.find({
    userId,
    classification: { $ne: "non_content" },
  })
    .sort({ receivedAt: -1 })
    .limit(safeLimit);

  return docs.map((doc) => {
    const firstItem = Array.isArray(doc.normalizedItems) ? doc.normalizedItems[0] : undefined;
    const title = firstItem?.title || firstItem?.caption || doc.messageText || null;
    return {
      id: doc._id.toString(),
      mid: doc.mid || "",
      classification: doc.classification,
      status: doc.status as InstagramActivityItem["status"],
      title: title ? String(title).slice(0, 140) : null,
      mediaId: firstItem?.mediaId ?? null,
      resourceId: Array.isArray(doc.resourceIds) && doc.resourceIds[0] ? doc.resourceIds[0] : null,
      error: doc.lastError ?? null,
      replyStatus: (doc.replyStatus as InstagramActivityItem["replyStatus"]) ?? "none",
      canRetry: ["failed", "dead_letter", "skipped"].includes(doc.status),
      receivedAt: (doc.receivedAt ?? doc.createdAt).toISOString(),
      processedAt: doc.processedAt ? doc.processedAt.toISOString() : null,
    };
  });
}
