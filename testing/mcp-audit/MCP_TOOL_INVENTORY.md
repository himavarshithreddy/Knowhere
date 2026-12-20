# MCP Tool, Resource & Prompt Inventory

## 1. Registered MCP Tools (`server/src/mcp/tools.ts`)
| Tool | Title | Input Schema | Output Schema | Auth / Scope | UI Resource |
|---|---|---|---|---|---|
| `search` | Search Knowhere | `{ query: string, limit?: number }` (clamped `1..20`) | `{ results: [{ id, title, url?, type, aiDescription?, score }] }` | `oauth2` (`knowhere:read`) | `ui://knowhere/search-results.html` (modal) |
| `fetch` | Fetch Resource Content | `{ id: string }` (validated via `mongoose.isValidObjectId`) | `{ id, title, content }` | `oauth2` (`knowhere:read`) | None |
| `list_categories` | List Categories | `{}` | `{ categories: [{ id, name }] }` | `oauth2` (`knowhere:read`) | None |

## 2. Registered MCP Resources (`server/src/mcp/widget.ts`)
| Name | URI | MIME Type | Source |
|---|---|---|---|
| `Search Results Widget` | `ui://knowhere/search-results.html` | `text/html;profile=mcp-app` | `server/mcp-widget/dist/widget.html` |

## 3. Registered MCP Prompts
- **None implemented.** No `mcpServer.prompt(...)` registrations exist in `server/src/mcp/`.

## 4. Missing Write / Management Tools
- No MCP tools exist for `create_resource`, `update_resource`, `delete_resource`, `create_category`, or `update_mission`.
