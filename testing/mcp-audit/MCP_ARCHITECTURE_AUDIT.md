# MCP Architecture Audit

## 1. Server Topology & Transports
- **Standalone MCP Server:** `server/src/mcp-server.ts` initializes Express on `config.mcpPort` (default `3001`), connects MongoDB (`connectDb()`), registers tools and widget, and mounts `mcpRouter` at `/mcp`.
- **Main API Server:** `server/src/index.ts` mounts `oauthRouter` at `/` (`/.well-known/oauth-protected-resource`, `/.well-known/oauth-authorization-server`, `/oauth/authorize`, `/oauth/token`), **but does not mount `mcpRouter`**.
- **Transport:** `server/src/mcp/http.ts` uses `SSEServerTransport("/mcp/messages", res)` on `GET /mcp` and `GET /mcp/sse`, and `POST /mcp/messages?sessionId=...`.
- **Context Propagation:** `mcpContextStorage` (`AsyncLocalStorage<{ req }>`) in `server/src/middleware/oauthAuth.ts` forwards the Express request from `POST /mcp/messages` into tool handlers.

## 2. Defect Fixed: Singleton McpServer Session Collision
- **Before:** `server/src/mcp/http.ts` connected every incoming SSE client to a single module-level `mcpServer` singleton (`server/src/mcp/server.ts`), causing concurrent clients to overwrite the active transport.
- **Fix Applied:** Added `createMcpServer()` factory in `server/src/mcp/server.ts`, updated `registerTools(targetServer)` and `registerWidget(targetServer)` to accept a session server, and updated `server/src/mcp/http.ts` to instantiate and clean up (`sessionServer.close()`) one `McpServer` per SSE connection.

## 3. Android Integration Status
- **Verified Finding:** `android/app/src/main/kotlin/` contains **no MCP client, no MCP SSE/HTTP transport, and no MCP OAuth PKCE flow**. Android talks exclusively to REST endpoints (`/api/*`) on `https://theknowhere.space/`.

## 4. Remaining Architectural Gaps
- `mcpRouter` is not mounted on `server/src/index.ts` (confirmed by live `HEAD https://theknowhere.space/mcp/sse` timing out while `/.well-known/oauth-protected-resource` returned `200 OK`).
- Streamable HTTP (`StreamableHTTPServerTransport`) is not yet implemented alongside legacy SSE.
