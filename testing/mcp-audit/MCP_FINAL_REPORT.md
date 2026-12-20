# MCP Final Audit Report

## 1. Executive Summary
- **Server Build & Automated Tests:** `npm run build` (`tsc` + `mcp-widget` Vite build) and `npx vitest run` passed (**12 test files, 64/64 tests passing**, mocked DB/OpenRouter).
- **Live Hosted Probes (`https://theknowhere.space`):**
  - `/.well-known/oauth-protected-resource` → `200 OK`
  - `/.well-known/oauth-authorization-server` → `200 OK`
  - `/mcp/sse` → **Timed out** (`mcpRouter` is only wired in `server/src/mcp-server.ts` on port `3001`, not in `server/src/index.ts`).
- **Android App:** Contains **no MCP client/bridge**; all Android operations use the REST API (`/api/*`).

## 2. What Works
- OAuth 2.1 discovery metadata, PKCE `S256` token exchange, and JWT `aud` verification (`oauthAuth.ts`).
- Read-only MCP tools (`search`, `fetch`, `list_categories`) and `ui://knowhere/search-results.html` widget (`mcp-widget/dist/widget.html`).
- Per-session `McpServer` isolation (`createMcpServer()`), Vault/Trash exclusion, `ObjectId` validation, regex escaping, and `noteBody` embedding inclusion (all fixed and covered by regression tests).

## 3. What Doesn't / Remaining Gaps
1. **No Android MCP integration** (Android is REST-only).
2. **`mcpRouter` is not mounted on `server/src/index.ts`** — unless the standalone `mcp-server.ts` process is separately deployed and routed on `https://theknowhere.space/mcp`, live MCP SSE clients cannot connect.
3. **No OAuth `refresh_token` grant** (1-hour JWT lifetime only).
4. **No write/mutation MCP tools or MCP prompts**.
5. **Live MongoDB Atlas `$vectorSearch` + live OpenRouter embedding calls** were not tested against a live seeded Atlas cluster in this audit.

## 4. Production Readiness Verdict
- **Not yet production-ready for external MCP clients** until `mcpRouter` (from `server/src/mcp-server.ts`) is actually deployed/routed in production and end-to-end SSE + Atlas `$vectorSearch` are verified against the live database. The code-level security and data-isolation defects discovered during this audit are now fixed and verified by automated regression tests.
