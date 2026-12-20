# MCP Embeddings & Semantic Search Audit

## 1. Embedding Generation (`server/src/services/embedding.ts`)
- **Provider & Model:** OpenRouter (`https://openrouter.ai/api/v1`) via `OpenAI` SDK, model `config.embeddingModel` (default `google/gemini-embedding-001`), rate-limited with `PQueue({ concurrency: 5 })`.
- **Storage:** `Resource.embedding` (`[Number]`, `select: false`) in MongoDB (`server/src/models/index.ts`), updated asynchronously on `POST /api/resources` and `PUT /api/resources/:id`.
- **Defect Fixed (`noteBody` omitted):** `generateResourceEmbedding` previously concatenated `title`, `description`, `aiDescription`, `tags`, `metadata.siteName`, and `url`, omitting `noteBody`. Added `resource.noteBody` so text notes are embedded properly.

## 2. Hybrid Search (`server/src/services/search.ts`)
- **Vector Search:** MongoDB Atlas `$vectorSearch` (`index: "vector_index"`, `path: "embedding"`, `numCandidates: 100`), gracefully falling back to `[]` if the Atlas index is unavailable.
- **Keyword Search:** Regex `$or` query combined with Reciprocal Rank Fusion (`K = 60`).
- **Defects Fixed:**
  - Added `noteBody` to `keywordSearch` `$or` fields.
  - Escaped regex metacharacters (`escapeRegex`) to prevent `SyntaxError` / ReDoS on queries like `[[[` or `(a+)+`.
  - Added `locked: { $ne: true }` filter to both `semanticSearch` and `keywordSearch`.

## 3. Verification Limits
- Unit tests (`embedding.test.ts`, `search.test.ts`) pass with mocked OpenRouter/Mongoose. Live Atlas `$vectorSearch` accuracy and live OpenRouter embedding calls were **not** executed against a seeded Atlas cluster in this session.
