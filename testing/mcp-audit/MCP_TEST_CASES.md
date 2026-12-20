# MCP Test Cases & Execution Results

Executed via `npx vitest run` in `server/` (`12 test files, 64 tests passed`, including `src/` and compiled `lib/`).

| ID | Suite | Scenario | Status | Type |
|---|---|---|---|---|
| MCP-01 | `tools.test.ts` | Registers `search`, `fetch`, `list_categories` | PASS | Automated Unit |
| MCP-02 | `tools.test.ts` | `search` returns `mcp/www_authenticate` error when unauthenticated | PASS | Automated Unit |
| MCP-03 | `tools.test.ts` | `search` short-circuits blank query without calling `hybridSearch` | PASS | Automated Unit |
| MCP-04 | `tools.test.ts` | `search` clamps `limit` to `[1, 20]` and returns `structuredContent` | PASS | Automated Unit |
| MCP-05 | `tools.test.ts` | `fetch` rejects invalid ObjectId without querying DB | PASS | Automated Unit |
| MCP-06 | `tools.test.ts` | `fetch` enforces `userId`, `deletedAt: null`, `locked: { $ne: true }` | PASS | Automated Unit |
| MCP-07 | `tools.test.ts` | `fetch` returns `noteBody` for authorized unlocked resource | PASS | Automated Unit |
| MCP-08 | `tools.test.ts` | `list_categories` scopes query to `userId` | PASS | Automated Unit |
| MCP-09 | `oauthAuth.test.ts` | Extracts UID for valid JWT with matching `aud` | PASS | Automated Unit |
| MCP-10 | `oauthAuth.test.ts` | Rejects missing/malformed Bearer, wrong `aud`, expired/invalid JWT | PASS | Automated Unit |
| MCP-11 | `oauth.test.ts` | `/.well-known/oauth-protected-resource` returns metadata | PASS | Automated + Live (`200 OK`) |
| MCP-12 | `oauth.test.ts` | `/oauth/authorize` rejects `javascript:` and `http://evil.com` `redirect_uri` | PASS | Automated Regression |
| MCP-13 | `oauth.test.ts` | `/oauth/token` rejects expired `AuthCode` and deletes it | PASS | Automated Regression |
| MCP-14 | `oauth.test.ts` | `/oauth/token` exchanges valid PKCE S256 code for MCP JWT | PASS | Automated Regression |
| MCP-15 | `search.test.ts` | `keywordSearch` enforces `locked: { $ne: true }`, `deletedAt: null`, `archived: false` | PASS | Automated Regression |
| MCP-16 | `search.test.ts` | `keywordSearch` escapes regex metacharacters (`[[[ (test)+`) | PASS | Automated Regression |
| MCP-17 | `embedding.test.ts` | `generateResourceEmbedding` includes `noteBody` in embedding input | PASS | Automated Regression |
| MCP-18 | Live HTTP | `HEAD https://theknowhere.space/mcp/sse` | TIMEOUT | Live Probe (`mcpRouter` not mounted in `index.ts`) |
