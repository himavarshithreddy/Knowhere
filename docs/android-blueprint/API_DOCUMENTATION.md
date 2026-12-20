# API Documentation

## 1. Base Configuration & Authentication

- **Base URL:** Hosted server origin (e.g., `https://<host>`), all primary endpoints mounted under `/api/*` (except OAuth endpoints at `/`).
- **Global Middleware (`server/src/index.ts`):** `compression`, `cors({ origin: config.clientUrl, credentials: true })`, `express.json({ limit: "2mb" })`, `express.urlencoded({ extended: true })`, `cookieParser()`.
- **Authentication Mechanism (`server/src/middleware/auth.ts`):**
  - `setAuthCookie`: Sets an `httpOnly`, `sameSite: "lax"`, `secure: nodeEnv === "production"` cookie named `token` containing a 30-day JWT (`{ uid }`, signed with `config.jwtSecret`).
  - `requireAuth`: Reads `req.cookies.token`, verifies JWT, and attaches `req.auth = { uid }`. Returns `401 { error: "Authentication required." }` or `401 { error: "Invalid or expired session." }` on failure.
  - **Android Note:** OkHttp `CookieJar` (e.g., `JavaNetCookieJar` or `PersistentCookieJar`) is required if using existing cookie auth as-is.
- **Error Format:** Standard JSON `{ error: string }`.

---

## 2. Health

| Method | Path | Auth | Response |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | None | `200 { ok: true, browser: browserMetrics }` |

---

## 3. Authentication & Coordinates

### 3.1 Standard Auth (`/api/auth`)

| Method | Path | Auth | Request Body | Response & Errors |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/session` | None | `{ idToken: string }` | Verifies Firebase ID token, upserts Google user, sets `token` cookie. `200 { ok: true }`. Errors: `400`, `401`. |
| `POST` | `/api/auth/logout` | None | — | Clears `token` cookie. `200 { ok: true }`. |
| `GET` | `/api/auth/me` | `requireAuth` | — | `200 { uid, displayName, email, photoURL, authProvider, profile: UserProfile }`. Errors: `401`, `404`. |

### 3.2 Coordinates Auth (`/api/auth/coords`)

| Method | Path | Auth / Rate Limit | Request | Response & Errors |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/auth/coords/suggestions` | None, 30/min | Query: `count` (`1..8`, default `4`) | `200 { suggestions: string[] }`. Errors: `429`, `503`. |
| `POST` | `/api/auth/coords/enter` | None, 20/min | `{ coords?: string, code?: string, email?: string, idToken?: string }` | Existing coords: verifies bcrypt hash, sets cookie → `200 { ok: true }` (or `401`).<br>New coords without email: `200 { needsEmail: true }`.<br>New coords with `email` + `idToken`: verifies Firebase token, creates user, sets cookie → `201 { ok: true, created: true }`. Errors: `400`, `401`, `429`. |
| `POST` | `/api/auth/coords/recover/prepare` | None, 5/min | `{ email: string }` | Ensures Firebase recovery user exists. Always `200 { ok: true, message: string }`. Errors: `400`, `429`. |
| `POST` | `/api/auth/coords/recover/complete` | None, 10/min | `{ idToken: string, coords: string }` | Verifies Firebase token, updates Coords lookup/hash, sets cookie → `200 { ok: true, coords }`. Errors: `400`, `401`, `403`, `404`, `429`. |

---

## 4. Profile & Account

| Method | Path | Auth | Request Body | Response & Errors |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/me` | `requireAuth` | — | `200 UserProfile`. Errors: `401`, `404`. |
| `PATCH` | `/api/me` | `requireAuth` | `{ onboardingComplete?, preferences?: { density?, view?, lastCategoryId? }, density?, view?, lastCategoryId? }` | `200 UserProfile`. Errors: `401`, `404`. |
| `DELETE` | `/api/account` | `requireAuth` | — | Deletes all user `Resource`, `Category`, `User` docs, Firebase Storage files, and Firebase Auth user; clears cookie. `200 { ok: true }`. |

---

## 5. Categories (`/api/categories`)

All endpoints require `requireAuth`.

| Method | Path | Request Body | Response & Errors |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/categories` | — | `200 Category[]` (sorted by `order` ascending). |
| `POST` | `/api/categories` | `{ name: string }` | `201 Category`. Errors: `400`, `409` (duplicate `normalizedName`). |
| `PATCH` | `/api/categories/reorder` | `{ order: string[] }` | Updates `order` by array index. `200 Category[]`. Errors: `400`. |
| `PATCH` | `/api/categories/:id` | `{ name: string }` | Disallows renaming `isDefault`. `200 Category`. Errors: `400`, `404`, `409`. |
| `DELETE` | `/api/categories/:id` | `{ destinationId: string }` | Disallows deleting `isDefault` or `id === destinationId`. Reassigns resources to `destinationId`. `200 { ok: true }`. Errors: `400`, `404`. |

---

## 6. Resources & Files

All endpoints require `requireAuth`.

| Method | Path | Request | Response & Errors |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/resources` | Query: `intentType?`, `actionStatus?` | `200 Resource[]` (sorted `createdAt` desc). |
| `POST` | `/api/resources` | `{ type, title?, description?, categoryId, url?, noteBody?, metadata?, locked?, intentType?, remindAt? }` | Creates resource, logs `"save"` event, updates `lastCategoryId`, triggers async AI classification + embedding. `201 Resource`. Errors: `400`. |
| `POST` | `/api/resources/:id/upload` | `multipart/form-data` (`file`, max 25 MB, JPEG/PNG/WebP/GIF/PDF) | Uploads to Firebase Storage, sets `storagePath`, `downloadUrl`, `fileName`, `fileSize`, `contentType`. `200 Resource`. Errors: `400`, `404`. |
| `PATCH` | `/api/resources/:id` | Partial subset of `title`, `description`, `categoryId`, `url`, `noteBody`, `metadata`, `favorite`, `archived`, `locked`, `deletedAt`, `intentType`, `actionStatus`, `tags`, `targetDate`, `remindAt`, `milestones` | Updates resource, logs `InteractionEvent` (`trash`/`complete`/`build`/`archive`), regenerates embedding if text changed. `200 Resource`. Errors: `404`. |
| `POST` | `/api/resources/:id/view` | `{ type?: string }` (default `"open"`) | Increments `viewCount`, updates `lastViewedAt`, logs `InteractionEvent`. `200 { ok: true, viewCount, lastViewedAt }`. Errors: `404`. |
| `DELETE` | `/api/resources/trash/empty` | — | Deletes stored files and DB docs for all `deletedAt != null`. `200 { ok: true }`. |
| `DELETE` | `/api/resources/:id` | — | Deletes stored file and DB doc. `200 { ok: true }`. Errors: `404`. |
| `GET` | `/api/files/*` | Path param `storagePath` | Streams file from Firebase Storage if `storagePath.startsWith("users/${uid}/")`. Errors: `403`, `404`. |

---

## 7. Metadata, Intelligence, Rediscovery, Stats & Export

All endpoints require `requireAuth`.

| Method | Path | Request | Response & Errors |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/metadata/extract` | `{ url: string }` | `200 ExtractedMetadata` (or `{ title, siteName, previewUnavailable: true }`). Errors: `400`. |
| `GET` | `/api/rediscovery/dashboard` | — | `200 { transmissions: [{ resource, reason }], activeMissions, brokenPromises, opportunities, weeklyRecap, intelligence }`. |
| `GET` | `/api/interests` | — | `200 { interests: InterestCluster[] }` (top 15 primary-tag clusters). |
| `GET` | `/api/interests/:id/related` | — | `200 { related: Resource[] }` (up to 5 tag-matched resources). Errors: `404`. |
| `GET` | `/api/stats` | — | `200 { savedCount, rediscoverClicks, projectsStarted, projectsCompleted, forgottenCount, dormantIdeas, activationRate, topInterests }`. |
| `POST` | `/api/stats/search` | `{ query: string, resultsCount?: number }` | Logs `SearchEvent`. `200 { ok: true }`. |
| `GET` | `/api/export` | Query: `format?: "csv" \| "json"` (default `"json"`) | `200 { format, content: string }`. |

---

## 8. Vault (`/api/vault`)

All endpoints require `requireAuth`.

| Method | Path | Request Body | Response & Errors |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/vault/setup` | `{ pin: string }` (4 chars) | Sets `user.vaultPin`. `200 { ok: true }`. Errors: `400` (invalid PIN or already set), `404`. |
| `POST` | `/api/vault/verify` | `{ pin: string }` | Compares against `user.vaultPin`. `200 { ok: true }`. Errors: `400`, `401` (`Incorrect PIN`), `404`. |
| `POST` | `/api/vault/reset` | — | Clears `user.vaultPin` and **permanently deletes** all `locked: true` resources for user. `200 { ok: true }`. Errors: `404`. |

---

## 9. Push Notifications (`/api/push`)

| Method | Path | Auth | Request Body | Response & Errors |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/push/ack` | None (HMAC `ackToken`) | `{ ackToken: string }` | Marks `NotificationLedger` clicked. `200 { ok: true }`. Errors: `400`, `403`. |
| `GET` | `/api/push/public-key` | `requireAuth` | — | `200 { publicKey: string }`. |
| `POST` | `/api/push/subscribe` | `requireAuth` | `{ endpoint: string, keys: { p256dh, auth } }` | Stores web-push subscription. `201 { ok: true }`. Errors: `400`, `404`, `500`. |
| `POST` | `/api/push/unsubscribe` | `requireAuth` | `{ endpoint: string }` | Removes subscription. `200 { ok: true }`. Errors: `400`, `404`, `500`. |
| `POST` | `/api/push/test` | `requireAuth` | — | Sends test push to all user subscriptions. `200 { ok: true, sentCount, failCount }`. |
| `POST` | `/api/push/trigger-daily` | `requireAuth` | — | Generates & sends daily rediscovery push. `200 { ok: true, sentCount, failCount, sentPayloads }`. |

> **Android Note:** Web Push (`VAPID`) is browser-specific. For native Android notifications, either add an FCM device-token registration endpoint on `server/` or use Android `WorkManager` to poll/schedule local notifications.
