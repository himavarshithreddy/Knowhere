# MCP Sharing & Permissions Audit

## 1. Android Native Sharing (`ShareOverlayActivity`)
- Android's Share Sheet (`ACTION_SEND` for `text/plain`, `image/*`, `application/pdf`) communicates with the REST API (`POST /api/metadata/extract`, `POST /api/resources`), **not** through MCP.
- Verified end-to-end on Galaxy S23 (`RZCX51MN7QE`): shared Instagram Reel URL extracted via `Regex("https?://[^\\s]+")`, `POST /api/metadata/extract` returned `200 OK`, and `POST /api/resources` returned `201 Created`.

## 2. MCP Scopes & Permissions
- Only one OAuth scope is defined: `knowhere:read`.
- All 3 MCP tools (`search`, `fetch`, `list_categories`) are read-only (`annotations: { readOnlyHint: true }`) and scoped to `userId === decoded.sub`.
- No cross-user sharing or collaborative resource permissions exist in the data model or MCP layer.
