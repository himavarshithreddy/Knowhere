# MCP Authentication & Authorization Audit

## 1. OAuth 2.1 Discovery & PKCE Flow (`server/src/routes/oauth.ts`)
- `GET /.well-known/oauth-protected-resource` — returns `resource`, `authorization_servers`, `scopes_supported: ["knowhere:read"]`. **Verified live on `https://theknowhere.space` (`200 OK`)**.
- `GET /.well-known/oauth-authorization-server` — returns `issuer`, `authorization_endpoint`, `token_endpoint`, `code_challenge_methods_supported: ["S256"]`. **Verified live on `https://theknowhere.space` (`200 OK`)**.
- `GET /oauth/authorize` — checks `req.cookies?.token` (matches `server/src/middleware/auth.ts`), generates 32-byte `AuthCode` (10-minute expiry), redirects with `code` + `state`.
- `POST /oauth/token` — validates `grant_type=authorization_code`, verifies PKCE `S256`, deletes `AuthCode`, signs 1-hour JWT (`sub`, `aud: config.mcpResourceUrl`, `scopes: ["knowhere:read"]`).

## 2. Token Verification (`server/src/middleware/oauthAuth.ts`)
- `extractUserFromMcpContext()` extracts `Authorization: Bearer <token>`, verifies JWT signature with `config.jwtSecret`, and enforces `decoded.aud === config.mcpResourceUrl`.
- Missing/invalid/expired tokens trigger `authError()` with `_meta["mcp/www_authenticate"]` pointing to `/.well-known/oauth-protected-resource`.

## 3. Defects Fixed
1. **Open Redirect in `/oauth/authorize`:** `redirect_uri` was previously accepted with any scheme/host (including `javascript:` or arbitrary `http://`). Fixed to require `https:` or `http://localhost` / `http://127.0.0.1`.
2. **Expired AuthCode Acceptance in `/oauth/token`:** `AuthCode.findOne` did not check `expiresAt < Date.now()`, relying solely on MongoDB's background TTL sweep. Added explicit expiration check and deletion.

## 4. Remaining Gaps
- No `refresh_token` grant (`grant_type=refresh_token`) — clients must re-authorize every 1 hour when the JWT expires.
- `/oauth/authorize` redirects unauthenticated users to `${config.clientUrl}/login?returnTo=...`; no `client_id` allowlist/registration check is enforced beyond `client_id` presence.
