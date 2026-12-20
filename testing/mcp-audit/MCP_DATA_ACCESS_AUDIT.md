# MCP Data Access & User Isolation Audit

## 1. User Isolation
- `search` passes `user.uid` into `hybridSearch(user.uid, ...)` which filters `userId` in both `$vectorSearch` and `Resource.find`.
- `fetch` queries `Resource.findOne({ _id: id, userId: user.uid, deletedAt: null, locked: { $ne: true } })`.
- `list_categories` queries `Category.find({ userId: user.uid }).sort({ order: 1 })`.

## 2. Critical Defects Fixed
1. **Vault-Locked & Trashed Resources Exposed via MCP:**
   - `semanticSearch` and `keywordSearch` in `server/src/services/search.ts` did not exclude `locked: true` resources.
   - `fetch` in `server/src/mcp/tools.ts` did not exclude `locked: true` or `deletedAt != null` resources, allowing any MCP client to read PIN-locked Vault notes.
   - **Fix Applied:** Enforced `locked: { $ne: true }` in `semanticSearch` and `keywordSearch` by default (`excludeLocked?: boolean`), and enforced `deletedAt: null, locked: { $ne: true }` in `fetch`.
2. **Unhandled `CastError` on Invalid `id` in `fetch`:**
   - Added `mongoose.isValidObjectId(id)` guard returning `{ isError: true, content: [{ type: "text", text: "Invalid resource ID." }] }`.
3. **Blank Search Query & Unclamped Limit:**
   - `search` now short-circuits blank queries without hitting MongoDB/OpenRouter and clamps `limit` to `[1, 20]`.
