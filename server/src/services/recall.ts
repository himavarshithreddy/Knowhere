import OpenAI from "openai";
import { config } from "../config.js";
import { hybridSearch, type SearchOptions, type SearchResult } from "./search.js";

let ai: OpenAI | null = null;
if (config.openRouterKey) {
  ai = new OpenAI({
    baseURL: "https://openrouter.ai/api/v1",
    apiKey: config.openRouterKey,
  });
}

export interface RecallOptions extends SearchOptions {
  skipRewrite?: boolean;
  skipRerank?: boolean;
}

const REWRITE_TIMEOUT_MS = 3000;
const RERANK_TIMEOUT_MS = 4500;

/**
 * Expands longer natural-language queries into 1-2 focused search queries
 * so conversational questions match saved notes/videos even without exact wording.
 */
export async function rewriteQueryForRecall(
  query: string,
  client: OpenAI | null = ai,
  forceExpand = false
): Promise<string[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
  if (!client || (!forceExpand && wordCount < 5)) {
    return [trimmed];
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REWRITE_TIMEOUT_MS);
    try {
      const resp = await client.chat.completions.create(
        {
          model: config.llmModel,
          temperature: 0.1,
          max_tokens: 150,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "user",
              content: `Convert the user's conversational query into 1 or 2 concise keyword/concept search queries to search a personal second-brain library. Return JSON: {"queries": ["..."]}.\n\nUser query: "${trimmed}"`,
            },
          ],
        },
        { signal: controller.signal }
      );
      const raw = resp.choices?.[0]?.message?.content;
      if (!raw) return [trimmed];
      const parsed = JSON.parse(raw);
      const expanded = Array.isArray(parsed?.queries)
        ? parsed.queries
            .filter((q: unknown): q is string => typeof q === "string" && q.trim().length > 0)
            .map((q: string) => q.trim())
            .slice(0, 2)
        : [];
      return Array.from(new Set([trimmed, ...expanded]));
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return [trimmed];
  }
}

/**
 * Uses a fast LLM pass to reject superficial keyword matches and order
 * genuinely relevant memories first. Falls back to raw hybrid order on error/timeout.
 */
export async function rerankAndFilterResults(
  query: string,
  candidates: SearchResult[],
  limit: number,
  client: OpenAI | null = ai
): Promise<SearchResult[]> {
  if (candidates.length === 0) return [];
  if (!client) return candidates.slice(0, limit);

  const compactCandidates = candidates.slice(0, 15).map((item) => ({
    id: item.resource._id.toString(),
    title: item.resource.title || item.resource.url || "Untitled",
    type: item.resource.type,
    siteName: item.resource.metadata?.siteName,
    url: item.resource.url,
    intentType: item.resource.intentType || "unclassified",
    whySaved: item.resource.description ? item.resource.description.slice(0, 220) : undefined,
    summary: item.resource.aiDescription ? item.resource.aiDescription.slice(0, 450) : undefined,
    noteSnippet: item.resource.noteBody ? item.resource.noteBody.slice(0, 400) : undefined,
    tags: Array.isArray(item.resource.tags) ? item.resource.tags.slice(0, 8) : [],
  }));

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), RERANK_TIMEOUT_MS);
    try {
      const resp = await client.chat.completions.create(
        {
          model: config.llmModel,
          temperature: 0,
          max_tokens: 250,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "user",
              content: `You are a recall-biased relevance filter for a personal second brain.
Given the user's query and candidate saved items, keep every candidate that is relevant or could plausibly be helpful to the user's intent (prefer keeping borderline relevant memories over missing a useful one; only exclude candidates that are clearly unrelated), ordered from most relevant to least relevant.
Return JSON: {"relevantIds": ["id1", "id2"]}. Return {"relevantIds": []} only if none of the candidates relate to the query.

Query: "${query}"
Candidates: ${JSON.stringify(compactCandidates)}`,
            },
          ],
        },
        { signal: controller.signal }
      );
      const raw = resp.choices?.[0]?.message?.content;
      if (!raw) return candidates.slice(0, limit);
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed?.relevantIds)) {
        return candidates.slice(0, limit);
      }

      const byId = new Map(candidates.map((c) => [c.resource._id.toString(), c]));
      const filtered: SearchResult[] = [];
      const seen = new Set<string>();
      for (const id of parsed.relevantIds) {
        if (typeof id !== "string" || seen.has(id)) continue;
        const match = byId.get(id);
        if (match) {
          seen.add(id);
          filtered.push(match);
        }
      }
      // Guardrail: recall-first protection — never drop hybrid matches, strong semantic hits (>= 0.78), or strong keyword matches (>= 0.70)
      for (const c of candidates) {
        const cid = c.resource._id.toString();
        if (seen.has(cid)) continue;
        const strongAnchor =
          c.matchType === "hybrid" ||
          (c.semanticScore ?? 0) >= 0.78 ||
          (c.keywordScore ?? 0) >= 0.70;
        if (strongAnchor) {
          seen.add(cid);
          filtered.push(c);
        }
      }
      return filtered.slice(0, limit);
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return candidates.slice(0, limit);
  }
}

/**
 * Contextual recall pipeline: optional query rewriting -> hybrid retrieval -> relevance filtering & reranking.
 */
export async function contextualRecall(
  userId: string,
  query: string,
  options: RecallOptions = {}
): Promise<SearchResult[]> {
  const limit = options.limit || 10;
  const trimmed = query.trim();
  if (!trimmed) return [];

  const queries = options.skipRewrite ? [trimmed] : await rewriteQueryForRecall(trimmed);
  const perQueryLimit = Math.min(Math.max(limit * 2, 10), 25);

  let searchBatches = await Promise.all(
    queries.map((q) => hybridSearch(userId, q, { ...options, limit: perQueryLimit }))
  );

  // Fallback: if a short (<5 words) query returned 0 hits (e.g. typo/synonym/multilingual), expand once and retry
  const initialTotal = searchBatches.reduce((sum, b) => sum + b.length, 0);
  if (initialTotal === 0 && !options.skipRewrite && queries.length === 1) {
    const expanded = await rewriteQueryForRecall(trimmed, ai, true);
    const extraQueries = expanded.filter((q) => q !== trimmed);
    if (extraQueries.length > 0) {
      const extraBatches = await Promise.all(
        extraQueries.map((q) => hybridSearch(userId, q, { ...options, limit: perQueryLimit }))
      );
      searchBatches = [...searchBatches, ...extraBatches];
    }
  }

  const mergedMap = new Map<string, SearchResult>();
  for (const batch of searchBatches) {
    for (const item of batch) {
      const id = item.resource._id.toString();
      const existing = mergedMap.get(id);
      if (!existing || item.score > existing.score) {
        mergedMap.set(id, item);
      }
    }
  }

  const merged = Array.from(mergedMap.values()).sort((a, b) => b.score - a.score);
  if (merged.length === 0) return [];
  if (options.skipRerank) return merged.slice(0, limit);

  return rerankAndFilterResults(trimmed, merged, limit);
}
