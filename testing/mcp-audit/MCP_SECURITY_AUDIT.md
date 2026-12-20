# MCP Security Audit

## Findings & Remediations
| ID | Severity | Finding | Status |
|---|---|---|---|
| SEC-MCP-01 | Critical | Vault-locked (`locked: true`) and trashed (`deletedAt != null`) resources were readable via MCP `search` & `fetch` | **FIXED** (`locked: { $ne: true }`, `deletedAt: null`) |
| SEC-MCP-02 | High | Open redirect in `GET /oauth/authorize` allowed arbitrary `redirect_uri` protocols/hosts (`javascript:`, `http://evil.com`) | **FIXED** (requires `https:` or `http://localhost` / `127.0.0.1`) |
| SEC-MCP-03 | High | `POST /oauth/token` did not explicitly reject expired `AuthCode` before MongoDB TTL cleanup | **FIXED** (`expiresAt < Date.now()` check + delete) |
| SEC-MCP-04 | Medium | Unescaped user regex in `keywordSearch` enabled `SyntaxError` / ReDoS | **FIXED** (`escapeRegex`) |
| SEC-MCP-05 | Medium | Unvalidated `id` in `fetch` caused Mongoose `CastError` | **FIXED** (`mongoose.isValidObjectId(id)`) |
| SEC-MCP-06 | Medium | Singleton `McpServer` in `http.ts` caused concurrent SSE session collisions | **FIXED** (`createMcpServer()` per connection) |
| SEC-MCP-07 | Low | `app.use(cors())` in `server/src/mcp-server.ts` allows any origin (`*`) | Open (recommended: restrict to `config.clientUrl` / known MCP hosts) |
