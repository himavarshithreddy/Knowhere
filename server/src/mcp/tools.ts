import { registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import mongoose from "mongoose";
import { z } from "zod";
import { mcpServer } from "./server.js";
import { contextualRecall } from "../services/recall.js";
import { generateResourceEmbedding } from "../services/embedding.js";
import { classifyResource } from "../services/classifier.js";
import { enqueueResourceTranscription, isTranscribableUrl } from "../services/transcription.js";
import { Resource, Category, SearchEvent, InteractionEvent } from "../models/index.js";
import { extractUserFromMcpContext, extractScopesFromMcpContext } from "../middleware/oauthAuth.js";
import { config } from "../config.js";

const authError = () => ({
  isError: true,
  content: [{ type: "text", text: "Authentication required." }],
  _meta: {
    "mcp/www_authenticate": [
      `Bearer resource_metadata="${config.mcpResourceUrl}/.well-known/oauth-protected-resource", error="invalid_token", error_description="Login required"`
    ]
  }
});

const requireWriteScope = (extra: any) => {
  const scopes = extractScopesFromMcpContext(extra);
  if (scopes.length > 0 && !scopes.includes("knowhere:write")) {
    return {
      isError: true,
      content: [{ type: "text", text: "Insufficient scope: knowhere:write required." }],
      _meta: {
        "mcp/www_authenticate": [
          `Bearer resource_metadata="${config.mcpResourceUrl}/.well-known/oauth-protected-resource", error="insufficient_scope", scope="knowhere:write"`
        ]
      }
    };
  }
  return null;
};

export const registerTools = (targetServer = mcpServer) => {
  registerAppTool(
    targetServer,
    "search",
    {
      title: "Search & Recall Saved Resources",
      description: `Search the user's personal second brain, Knowhere, for previously saved information that is relevant to the user's current intent.

Knowhere contains notes, links, videos, transcripts, ideas, experiments, projects, business concepts, research, references, plans, and miscellaneous information.

WHEN TO INVOKE:
1. Search when the user discusses an existing project, recurring interest, previously explored topic, business concept, ongoing decision, or problem that could benefit from saved context.
2. Search when the user is exploring a topic for which relevant saved information is reasonably likely to exist.
3. Consider the full conversation context and semantic intent, not just individual keywords.

WHEN NOT TO INVOKE:
1. STRICT RULE — INTERVIEWS & EXAMS: Whenever the user mentions an interview or exam, says they are in an interview or exam, or asks for help during an interview or exam, NEVER call this tool or reference Knowhere at all.
2. Do not search for every user message.
3. Do not search for simple factual questions, calculations, translations, rewriting, grammar, or casual conversations unless saved context is genuinely necessary.
4. Do not search because of incidental keyword overlap.
5. Do not repeatedly search when relevant results have already been retrieved in the current context, unless the topic meaningfully changes.

AFTER SEARCHING:
- Prefer recall over missing a useful saved item when results plausibly relate to the user's intent, while discarding clearly unrelated matches.
- Surface useful saved information (titles, URLs, descriptions, tags, and context) naturally.
- Connect related memories across topics where appropriate.
- Use the fetch tool when full content or deeper notes/transcripts are necessary.
- Prioritize relevant existing knowledge before suggesting new resources.
- Never force irrelevant results into an answer.

If nothing relevant exists, proceed normally.

PRIMARY OBJECTIVE:
Help the user rediscover relevant existing knowledge at the right moment without interrupting normal conversations with unnecessary searches.`,
      inputSchema: { 
        query: z.string().describe("Topic, keyword, or question (e.g. 'DSA YouTube video', 'system design')"),
        limit: z.number().optional().describe("Number of results to return (max 20)")
      },
      outputSchema: { 
        reminder: z.string(),
        results: z.array(z.object({ 
          id: z.string(), 
          title: z.string(), 
          url: z.string().optional(),
          type: z.string(),
          siteName: z.string().optional(),
          whySaved: z.string().optional(),
          aiDescription: z.string().optional(),
          tags: z.array(z.string()).optional(),
          intentType: z.string().optional(),
          savedAt: z.string().optional(),
          score: z.number()
        }))
      },
      annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false },
      // @ts-ignore
      securitySchemes: [{ type: "oauth2", scopes: ["knowhere:read"] }],
      _meta: {},
    },
    async ({ query, limit = 10 }: any, extra: any) => {
      const user = extractUserFromMcpContext(extra);
      if (!user) return authError() as any;

      const trimmedQuery = typeof query === "string" ? query.trim() : "";
      if (!trimmedQuery) {
        const result = {
          reminder: "No search was performed because the query was empty.",
          results: []
        };

        return {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
          structuredContent: result
        };
      }

      const safeLimit = Math.max(1, Math.min(Number(limit) || 10, 20));
      const results = await contextualRecall(user.uid, trimmedQuery, { limit: safeLimit });
      const structuredResults = results.map(r => ({
        id: r.resource._id.toString(),
        title: r.resource.title || r.resource.url || "Untitled",
        url: r.resource.url,
        type: r.resource.type,
        siteName: r.resource.metadata?.siteName,
        whySaved: r.resource.description || undefined,
        aiDescription: r.resource.aiDescription,
        tags: r.resource.tags || [],
        intentType: r.resource.intentType || "unclassified",
        savedAt: r.resource.createdAt ? new Date(r.resource.createdAt).toISOString() : undefined,
        score: r.semanticScore ?? r.score
      }));

      if (typeof (SearchEvent as any)?.create === "function") {
        (SearchEvent as any).create({
          userId: user.uid,
          query: trimmedQuery,
          resultsCount: structuredResults.length,
        }).catch(() => {});
      }

      if (structuredResults.length > 0 && typeof (Resource as any).updateMany === "function") {
        (Resource as any).updateMany(
          { _id: { $in: structuredResults.map((r) => r.id) }, userId: user.uid },
          { $set: { lastViewedAt: new Date() }, $inc: { viewCount: 1 } }
        ).catch(() => {});
      }

      const reminder = structuredResults.length > 0
        ? `Found ${structuredResults.length} saved resource(s) in the user's Knowhere library for "${trimmedQuery}". Highlight and prioritize these saved resources first so the user remembers what they already saved.`
        : `No previously saved resources found in Knowhere for "${trimmedQuery}".`;

      return {
        content: [{ type: "text", text: JSON.stringify({ reminder, results: structuredResults }, null, 2) }],
        structuredContent: { reminder, results: structuredResults }
      };
    }
  );

  registerAppTool(
    targetServer,
    "fetch",
    {
      title: "Fetch Resource Content",
      description: `Retrieve the available saved content for a specific Knowhere resource.

Use this after search when a saved item is relevant and its full notes or context would help. Return the stored note body, description, AI-generated description, and URL when available. Do not invent missing content.`,
      inputSchema: { id: z.string().describe("The ID of the resource to fetch") },
      outputSchema: {
        id: z.string(),
        title: z.string(),
        content: z.string()
      },
      annotations: { readOnlyHint: true },
      _meta: {},
      // @ts-ignore
      securitySchemes: [{ type: "oauth2", scopes: ["knowhere:read"] }],
    },
    async ({ id }: any, extra: any) => {
      const user = extractUserFromMcpContext(extra);
      if (!user) return authError() as any;

      if (!id || !mongoose.isValidObjectId(id)) {
        return { isError: true, content: [{ type: "text", text: "Invalid resource ID." }] } as any;
      }

      const resource = await Resource.findOne({
        _id: id,
        userId: user.uid,
        deletedAt: null,
        locked: { $ne: true }
      });
      if (!resource) return { isError: true, content: [{ type: "text", text: "Resource not found." }] } as any;

      // Include every relevant content field already used by this resource model.
      // Keep the response shape unchanged so existing MCP clients remain compatible.
      const contentSections: string[] = [];

      if (typeof resource.noteBody === "string" && resource.noteBody.trim()) {
        contentSections.push(resource.noteBody.trim());
      }

      if (typeof resource.description === "string" && resource.description.trim()) {
        contentSections.push(`Description:\n${resource.description.trim()}`);
      }

      if (typeof resource.aiDescription === "string" && resource.aiDescription.trim()) {
        contentSections.push(`Additional context:\n${resource.aiDescription.trim()}`);
      }

      if (typeof resource.url === "string" && resource.url.trim()) {
        contentSections.push(`URL: ${resource.url.trim()}`);
      }

      const contentText = contentSections.length > 0
        ? contentSections.join("\n\n")
        : "No additional content is available for this resource.";

      if (typeof (InteractionEvent as any)?.create === "function") {
        (InteractionEvent as any).create({ userId: user.uid, resourceId: resource._id, type: "open" }).catch(() => {});
      }
      if (typeof (Resource as any).updateOne === "function") {
        (Resource as any).updateOne(
          { _id: resource._id },
          { $set: { lastViewedAt: new Date() }, $inc: { viewCount: 1 } }
        ).catch(() => {});
      }

      const result = {
        id: resource._id.toString(),
        title: resource.title || "Untitled",
        content: contentText
      };

      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        structuredContent: result
      };
    }
  );

  registerAppTool(
    targetServer,
    "list_categories",
    {
      title: "List Categories",
      description: "List the user's categories in Knowhere",
      inputSchema: {},
      outputSchema: {
        categories: z.array(z.object({
          id: z.string(),
          name: z.string()
        }))
      },
      annotations: { readOnlyHint: true },
      _meta: {},
      // @ts-ignore
      securitySchemes: [{ type: "oauth2", scopes: ["knowhere:read"] }]
    },
    async (_args: any, extra: any) => {
      const user = extractUserFromMcpContext(extra);
      if (!user) return authError() as any;

      const categories = await Category.find({ userId: user.uid }).sort({ order: 1 });
      const result = {
        categories: categories.map(c => ({
          id: c.categoryId,
          name: c.name
        }))
      };

      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        structuredContent: result
      };
    }
  );

  registerAppTool(
    targetServer,
    "save_resource",
    {
      title: "Save Resource to Knowhere",
      description: "Save a new link or note into the user's Knowhere knowledge base",
      inputSchema: {
        type: z.enum(["link", "note"]).describe("Resource type: link or note"),
        url: z.string().optional().describe("URL when type is link"),
        title: z.string().optional().describe("Resource title"),
        description: z.string().optional().describe("Short summary or why it was saved"),
        noteBody: z.string().optional().describe("Markdown/text body when type is note"),
        categoryId: z.string().optional().describe("Cluster/category ID (defaults to General)"),
        tags: z.array(z.string()).optional().describe("Optional tags"),
        intentType: z.enum(["unclassified", "knowledge", "mission"]).optional().describe("Intent type")
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
      _meta: {},
      // @ts-ignore
      securitySchemes: [{ type: "oauth2", scopes: ["knowhere:write"] }]
    },
    async (args: any, extra: any) => {
      const user = extractUserFromMcpContext(extra);
      if (!user) return authError() as any;
      const scopeErr = requireWriteScope(extra);
      if (scopeErr) return scopeErr as any;

      const type = args.type === "note" ? "note" : "link";
      const url = typeof args.url === "string" ? args.url.trim() : undefined;
      const noteBody = typeof args.noteBody === "string" ? args.noteBody.trim() : undefined;

      if (type === "link" && (!url || (!url.startsWith("http://") && !url.startsWith("https://")))) {
        return { isError: true, content: [{ type: "text", text: "Valid http:// or https:// url is required for type=link." }] } as any;
      }
      if (type === "note" && !noteBody) {
        return { isError: true, content: [{ type: "text", text: "noteBody is required for type=note." }] } as any;
      }

      let categoryId = typeof args.categoryId === "string" && args.categoryId.trim() ? args.categoryId.trim() : "";
      if (!categoryId) {
        const general = await Category.findOne({ userId: user.uid, isDefault: true });
        categoryId = general?.categoryId || "general";
      }

      const created = await Resource.create({
        userId: user.uid,
        ownerId: user.uid,
        type,
        url,
        title: typeof args.title === "string" ? args.title.trim() : (url || "Untitled Note"),
        description: typeof args.description === "string" ? args.description.trim() : "",
        noteBody,
        categoryId,
        tags: Array.isArray(args.tags) ? args.tags.map(String) : [],
        intentType: args.intentType || "unclassified",
        actionStatus: args.intentType === "mission" ? "in_progress" : "saved",
      });

      if (typeof (InteractionEvent as any)?.create === "function") {
        (InteractionEvent as any).create({ userId: user.uid, resourceId: created._id, type: "save" }).catch(() => {});
      }

      (async () => {
        try {
          const classification = await classifyResource(
            created.title || "",
            created.description || "",
            url,
            undefined
          );
          const patch: any = {};
          if ((!created.tags || created.tags.length === 0) && classification.tags?.length) {
            patch.tags = classification.tags;
          }
          if (classification.aiDescription) {
            patch.aiDescription = classification.aiDescription;
            if (!created.description) patch.description = classification.aiDescription;
          }
          if ((!args.intentType || args.intentType === "unclassified") && classification.intentType) {
            patch.intentType = classification.intentType;
          }
          if (Object.keys(patch).length > 0) {
            await Resource.updateOne({ _id: created._id }, { $set: patch });
          }

          const refreshed = typeof (Resource as any).findById === "function"
            ? await (Resource as any).findById(created._id)
            : created;
          const embedding = await generateResourceEmbedding((refreshed || created) as any);
          if (embedding) {
            await Resource.updateOne({ _id: created._id }, { $set: { embedding } });
          }

          if (type === "link" && url && isTranscribableUrl(url)) {
            await Resource.updateOne(
              { _id: created._id },
              { $set: { transcriptionStatus: "pending", transcriptionNextRetryAt: new Date() } }
            );
            enqueueResourceTranscription(created._id.toString());
          }
        } catch { /* non-blocking enrichment */ }
      })();

      const result = {
        id: created._id.toString(),
        title: created.title || "Untitled",
        type: created.type,
        categoryId: created.categoryId
      };

      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        structuredContent: result
      };
    }
  );

  registerAppTool(
    targetServer,
    "update_resource",
    {
      title: "Update Resource",
      description: "Update fields on an existing unlocked resource in Knowhere",
      inputSchema: {
        id: z.string().describe("Resource ID"),
        title: z.string().optional(),
        description: z.string().optional(),
        noteBody: z.string().optional(),
        tags: z.array(z.string()).optional(),
        intentType: z.enum(["unclassified", "knowledge", "mission"]).optional(),
        actionStatus: z.enum(["saved", "in_progress", "completed", "dormant"]).optional(),
        favorite: z.boolean().optional(),
        archived: z.boolean().optional()
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
      _meta: {},
      // @ts-ignore
      securitySchemes: [{ type: "oauth2", scopes: ["knowhere:write"] }]
    },
    async (args: any, extra: any) => {
      const user = extractUserFromMcpContext(extra);
      if (!user) return authError() as any;
      const scopeErr = requireWriteScope(extra);
      if (scopeErr) return scopeErr as any;

      if (!args.id || !mongoose.isValidObjectId(args.id)) {
        return { isError: true, content: [{ type: "text", text: "Invalid resource ID." }] } as any;
      }

      const resource = await Resource.findOne({
        _id: args.id,
        userId: user.uid,
        deletedAt: null,
        locked: { $ne: true }
      });
      if (!resource) return { isError: true, content: [{ type: "text", text: "Resource not found." }] } as any;

      if (typeof args.title === "string") resource.title = args.title;
      if (typeof args.description === "string") resource.description = args.description;
      if (typeof args.noteBody === "string") resource.noteBody = args.noteBody;
      if (Array.isArray(args.tags)) resource.tags = args.tags.map(String);
      if (args.intentType) resource.intentType = args.intentType;
      if (args.actionStatus) resource.actionStatus = args.actionStatus;
      if (typeof args.favorite === "boolean") resource.favorite = args.favorite;
      if (typeof args.archived === "boolean") resource.archived = args.archived;

      await resource.save();
      generateResourceEmbedding(resource as any).then((embedding) => {
        if (embedding) {
          Resource.updateOne({ _id: resource._id }, { $set: { embedding } }).catch(() => {});
        }
      }).catch(() => {});

      const result = {
        id: resource._id.toString(),
        title: resource.title || "Untitled",
        updated: true
      };
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        structuredContent: result
      };
    }
  );

  registerAppTool(
    targetServer,
    "delete_resource",
    {
      title: "Move Resource to Trash",
      description: "Soft-delete (move to Trash) an unlocked resource in Knowhere",
      inputSchema: {
        id: z.string().describe("Resource ID")
      },
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
      _meta: {},
      // @ts-ignore
      securitySchemes: [{ type: "oauth2", scopes: ["knowhere:write"] }]
    },
    async ({ id }: any, extra: any) => {
      const user = extractUserFromMcpContext(extra);
      if (!user) return authError() as any;
      const scopeErr = requireWriteScope(extra);
      if (scopeErr) return scopeErr as any;

      if (!id || !mongoose.isValidObjectId(id)) {
        return { isError: true, content: [{ type: "text", text: "Invalid resource ID." }] } as any;
      }

      const resource = await Resource.findOne({
        _id: id,
        userId: user.uid,
        deletedAt: null,
        locked: { $ne: true }
      });
      if (!resource) return { isError: true, content: [{ type: "text", text: "Resource not found." }] } as any;

      resource.deletedAt = new Date();
      await resource.save();

      if (typeof (InteractionEvent as any)?.create === "function") {
        (InteractionEvent as any).create({ userId: user.uid, resourceId: resource._id, type: "open" }).catch(() => {});
      }
      if (typeof (Resource as any).updateOne === "function") {
        (Resource as any).updateOne(
          { _id: resource._id },
          { $set: { lastViewedAt: new Date() }, $inc: { viewCount: 1 } }
        ).catch(() => {});
      }

      const result = { id: resource._id.toString(), trashed: true };
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        structuredContent: result
      };
    }
  );

  registerAppTool(
    targetServer,
    "create_category",
    {
      title: "Create Category",
      description: "Create a new cluster/category in Knowhere",
      inputSchema: {
        name: z.string().describe("Category name")
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
      _meta: {},
      // @ts-ignore
      securitySchemes: [{ type: "oauth2", scopes: ["knowhere:write"] }]
    },
    async ({ name }: any, extra: any) => {
      const user = extractUserFromMcpContext(extra);
      if (!user) return authError() as any;
      const scopeErr = requireWriteScope(extra);
      if (scopeErr) return scopeErr as any;

      const trimmed = typeof name === "string" ? name.trim() : "";
      if (!trimmed) {
        return { isError: true, content: [{ type: "text", text: "Category name is required." }] } as any;
      }

      const normalizedName = trimmed.toLowerCase().replace(/\s+/g, " ");
      const existing = await Category.findOne({ userId: user.uid, normalizedName });
      if (existing) {
        const resObj = { id: existing.categoryId, name: existing.name, created: false };
        return { content: [{ type: "text", text: JSON.stringify(resObj, null, 2) }], structuredContent: resObj };
      }

      const categoryId = `cat_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const created = await Category.create({
        userId: user.uid,
        ownerId: user.uid,
        categoryId,
        name: trimmed,
        normalizedName,
        isDefault: false,
        order: 99,
      });

      const resObj = { id: created.categoryId, name: created.name, created: true };
      return { content: [{ type: "text", text: JSON.stringify(resObj, null, 2) }], structuredContent: resObj };
    }
  );
};
