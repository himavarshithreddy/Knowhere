import { Resource, type ResourceDoc } from "../models/index.js";
import { generateEmbedding } from "./embedding.js";

export interface SearchResult {
  resource: ResourceDoc;
  score: number;
  matchType: "semantic" | "keyword" | "hybrid";
  semanticScore?: number;
  keywordScore?: number;
}

export interface SearchOptions {
  type?: "link" | "note" | "image" | "pdf";
  limit?: number;
  excludeTrashed?: boolean;
  excludeArchived?: boolean;
  excludeLocked?: boolean;
  minSemanticScore?: number;
  minKeywordScore?: number;
}

const DEFAULT_MIN_SEMANTIC_SCORE = 0.77;
const DEFAULT_MIN_KEYWORD_SCORE = 0.25;

const STOPWORDS = new Set([
  "&", "a", "an", "and", "are", "as", "at", "be", "best", "by", "can", "could", "did", "do",
  "does", "find", "for", "from", "give", "good", "help", "how", "i", "in", "into", "is",
  "it", "knowhere", "looking", "me", "my", "need", "of", "on", "or", "resource", "resources",
  "save", "saved", "search", "should", "show", "some", "stuff", "that", "the", "things", "this",
  "to", "want", "was", "we", "were", "what", "when", "where", "which", "who", "why",
  "with", "would", "you", "your", "about"
]);

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const stripEdgePunctuation = (token: string): string =>
  token.replace(/^[("'\[{<¡¿.,:;!?]+|[)"'\]}>.,:;!?]+$/g, "");

export const extractSearchTerms = (query: string): string[] => {
  const rawTokens = query
    .trim()
    .split(/\s+/)
    .map(stripEdgePunctuation)
    .filter(Boolean);
  const meaningful = rawTokens.filter((t) => !STOPWORDS.has(t.toLowerCase()));
  return Array.from(new Set(meaningful.length > 0 ? meaningful : rawTokens));
};

const computeKeywordScore = (doc: any, terms: string[]): { ratio: number; weighted: number } => {
  if (terms.length === 0) return { ratio: 0, weighted: 0 };

  const titleAndTags = [
    doc.title,
    Array.isArray(doc.tags) ? doc.tags.join(" ") : "",
  ].filter(Boolean).join(" ").toLowerCase();

  const bodyText = [
    doc.description,
    doc.noteBody,
    doc.aiDescription,
    doc.metadata?.siteName,
    doc.url,
  ].filter(Boolean).join(" ").toLowerCase();

  const searchable = `${titleAndTags} ${bodyText}`.trim();
  if (!searchable) return { ratio: 1.0, weighted: 1.0 };

  let matched = 0;
  let weightedSum = 0;
  for (const term of terms) {
    const lower = term.toLowerCase();
    if (titleAndTags.includes(lower)) {
      matched++;
      weightedSum += 1.0;
    } else if (bodyText.includes(lower)) {
      matched++;
      weightedSum += 0.7;
    }
  }
  return {
    ratio: matched / terms.length,
    weighted: weightedSum / terms.length,
  };
};

export const semanticSearch = async (userId: string, query: string, options: SearchOptions = {}): Promise<SearchResult[]> => {
  const queryVector = await generateEmbedding(query);
  if (!queryVector) return [];

  const limit = options.limit || 20;
  const postFilter: any = { userId };
  if (options.excludeTrashed !== false) postFilter.deletedAt = null;
  if (options.excludeArchived !== false) postFilter.archived = false;
  if (options.excludeLocked !== false) postFilter.locked = { $ne: true };
  if (options.type) postFilter.type = options.type;

  try {
    const results = await Resource.aggregate([
      {
        $vectorSearch: {
          index: "vector_index",
          path: "embedding",
          queryVector,
          numCandidates: 100,
          limit: Math.min(Math.max(limit * 3, 30), 100),
          filter: { userId },
        }
      },
      {
        $project: {
          _id: 1,
          score: { $meta: "vectorSearchScore" }
        }
      }
    ]);
    
    // Hydrate to full ResourceDoc with post-filtering so Atlas index doesn't require every boolean field
    const docs = await Resource.find({ ...postFilter, _id: { $in: results.map(r => r._id) } });
    
    const filtered = results.map(r => {
      const doc = docs.find(d => d._id.equals(r._id));
      if (!doc) return null;
      return {
        resource: doc as any,
        score: r.score as number,
        semanticScore: r.score as number,
        matchType: "semantic" as const
      };
    }).filter(r => r !== null);
    
    return (filtered as any as SearchResult[]).slice(0, limit);
  } catch (error) {
    console.warn("Atlas Vector Search failed (perhaps index not created?), falling back to empty semantic results.", error);
    return [];
  }
};

export const keywordSearch = async (userId: string, query: string, options: SearchOptions = {}): Promise<SearchResult[]> => {
  const filter: any = { userId };
  if (options.excludeTrashed !== false) filter.deletedAt = null;
  if (options.excludeArchived !== false) filter.archived = false;
  if (options.excludeLocked !== false) filter.locked = { $ne: true };
  if (options.type) filter.type = options.type;

  const rawTerms = extractSearchTerms(query);
  const terms = rawTerms.map(escapeRegex);
  if (terms.length > 0) {
    const regex = new RegExp(terms.join("|"), "i");
    filter.$or = [
      { title: regex },
      { description: regex },
      { noteBody: regex },
      { aiDescription: regex },
      { "metadata.siteName": regex },
      { tags: { $in: [regex] } },
      { url: regex }
    ];
  }

  const requestedLimit = options.limit || 20;
  const candidatePoolLimit = Math.max(requestedLimit * 4, 80);
  const cursor: any = Resource.find(filter);
  const sortedCursor = typeof cursor.sort === "function" ? cursor.sort({ createdAt: -1 }) : cursor;
  const docs = await sortedCursor.limit(candidatePoolLimit);
  
  return docs
    .map((doc: any) => {
      const scored = rawTerms.length > 0 ? computeKeywordScore(doc, rawTerms) : { ratio: 1.0, weighted: 1.0 };
      return {
        resource: doc as any,
        score: scored.ratio,
        keywordScore: scored.ratio,
        _sortWeight: scored.weighted,
        matchType: "keyword" as const
      };
    })
    .sort((a: any, b: any) => (b._sortWeight - a._sortWeight) || (b.score - a.score))
    .slice(0, requestedLimit)
    .map(({ _sortWeight, ...rest }: any) => rest as SearchResult);
};

export const hybridSearch = async (userId: string, query: string, options: SearchOptions = {}): Promise<SearchResult[]> => {
  const limit = options.limit || 10;
  const minSemanticScore = options.minSemanticScore ?? DEFAULT_MIN_SEMANTIC_SCORE;
  const minKeywordScore = options.minKeywordScore ?? DEFAULT_MIN_KEYWORD_SCORE;
  const meaningfulTermCount = extractSearchTerms(query).length;
  
  const [semanticResults, keywordResults] = await Promise.all([
    semanticSearch(userId, query, { ...options, limit: limit * 2 }).catch((err) => {
      console.warn("semanticSearch failed unexpectedly:", err);
      return [] as SearchResult[];
    }),
    keywordSearch(userId, query, { ...options, limit: limit * 2 }).catch((err) => {
      console.warn("keywordSearch failed unexpectedly:", err);
      return [] as SearchResult[];
    })
  ]);
  
  // Reciprocal Rank Fusion (RRF)
  const K = 60;
  const scores = new Map<string, SearchResult>();
  
  semanticResults.forEach((r, rank) => {
    const id = r.resource._id.toString();
    scores.set(id, {
      resource: r.resource,
      score: 1 / (K + rank + 1),
      semanticScore: r.semanticScore ?? r.score,
      matchType: "semantic"
    });
  });
  
  keywordResults.forEach((r, rank) => {
    const id = r.resource._id.toString();
    const existing = scores.get(id);
    if (existing) {
      existing.score += 1 / (K + rank + 1);
      existing.keywordScore = r.keywordScore ?? r.score;
      existing.matchType = "hybrid";
    } else {
      scores.set(id, {
        resource: r.resource,
        score: 1 / (K + rank + 1),
        keywordScore: r.keywordScore ?? r.score,
        matchType: "keyword"
      });
    }
  });
  
  const merged = Array.from(scores.values())
    .filter((item) => {
      if (item.matchType === "hybrid") return true;
      if (item.matchType === "semantic") {
        return (item.semanticScore ?? 0) >= minSemanticScore;
      }
      // For keyword-only matches on multi-term queries (3+ meaningful terms), drop weak single-word incidental hits
      if (meaningfulTermCount >= 3) {
        return (item.keywordScore ?? 0) >= minKeywordScore;
      }
      return true;
    })
    .sort((a, b) => b.score - a.score);
  return merged.slice(0, limit);
};
