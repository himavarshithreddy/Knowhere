# Backend Integration Report (`https://theknowhere.space`)

Evidence: [backend_integration.txt](file:///s:/Code/Projects/Knowhere/testing/evidence/api/backend_integration.txt)

| Endpoint | Method | Auth | Observed HTTP | Latency | Verified Behavior |
| :--- | :--- | :--- | :---: | :---: | :--- |
| `/api/health` | `GET` | None | `200 OK` | 219ms | Returns `{"ok":true,"browser":...}` |
| `/api/auth/coords/suggestions?count=4` | `GET` | None | `200 OK` | 115ms | Returns 4 unique available Coords (`VM-6211`, etc.) |
| `/api/auth/me` | `GET` | Required | `401` | 61ms | Rejects unauthenticated requests |
| `/api/resources` | `GET` | Required | `401` | 24ms | Rejects unauthenticated requests |
| `/api/categories` | `GET` | Required | `401` | 28ms | Rejects unauthenticated requests |
| `/api/rediscovery/dashboard` | `GET` | Required | `401` | 30ms | Rejects unauthenticated requests |
| `/api/vault/verify` | `POST` | Required | `401` | 105ms | Rejects unauthenticated PIN verification |
| `/api/auth/coords/enter` | `POST` | None | `400` | 99ms | Rejects invalid Coords format (`"INVALID"`) |
| `/.well-known/oauth-protected-resource` | `GET` | None | `200 OK` | 34ms | Returns OAuth 2.1 metadata for `theknowhere.space` |

- **Mocked vs. Real:** All 9 calls above hit the live production host `https://theknowhere.space` over HTTPS.
- **Gap:** Authenticated CRUD flows against `theknowhere.space` require a live user session (Google Sign-In or Coords login) so we do not pollute production data with synthetic test users.
