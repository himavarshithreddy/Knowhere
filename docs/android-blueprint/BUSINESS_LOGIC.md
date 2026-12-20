# Business Logic & Workflows

## 1. Authentication & Recovery Workflows

### 1.1 Google Sign-In
1. User clicks **Continue with Google** → `signInWithPopup(auth, GoogleAuthProvider)` (persisted locally).
2. `onAuthStateChanged` fires → retrieves `idToken` → `POST /api/auth/session`.
3. Server verifies token via Firebase Admin, calls `bootstrapGoogleUser` (creates `User` + default `"General"` `Category` if new), sets 30-day `httpOnly` `token` cookie.
4. Client calls `GET /api/auth/me` and navigates to `/dashboard`.

### 1.2 Coordinates (`AA-0000`) Entry & Registration
1. Client formats input uppercase (`formatCoordsInput`: strips non-alphanumeric, inserts `-` after 2 letters, max 7 chars).
2. Once length reaches 7 (`COORDS_PATTERN`), client auto-submits `POST /api/auth/coords/enter`.
3. **Existing Coords:** Server computes `coordsLookup` (HMAC-SHA256 with `coordsPepper`), verifies `accessCodeHash` (bcrypt cost 12), sets `token` cookie → `200 { ok: true }`.
4. **New Coords:** Server returns `200 { needsEmail: true }`. Client prompts for recovery email, creates a temporary Firebase email/password user with a random 32-byte password, sends `{ coords, email, idToken }` to `/api/auth/coords/enter`, signs out of Firebase, and logs in via the issued session cookie.

### 1.3 Coords Recovery
1. User enters email → `POST /api/auth/coords/recover/prepare` ensures Firebase recovery account exists → Firebase `sendSignInLinkToEmail` sends link to `/recover?mode=beacon`.
2. Opening `/recover` verifies `isSignInWithEmailLink`, signs in via Firebase email link, collects new 7-char Coords, and calls `POST /api/auth/coords/recover/complete` to update `accessCodeLookup` and `accessCodeHash`.

---

## 2. Resource Creation, Upload & Enrichment Workflow

```mermaid
sequenceDiagram
    participant U as User
    participant W as ResourceForm
    participant S as Express Server
    participant AI as Classifier & Embedding

    U->>W: Enter URL / Note / File + Category + Description
    W->>S: (Link) Debounced 500ms POST /api/metadata/extract
    S-->>W: Title, description, image, favicon, siteName
    U->>W: Submit Form
    W->>S: POST /api/resources
    S-->>W: 201 Resource
    S--)AI: Async classifyResource() + generateResourceEmbedding()
    opt File attached (Image/PDF <= 25MB)
        W->>S: POST /api/resources/:id/upload (XHR progress)
        S-->>W: 200 Resource (storagePath + downloadUrl)
    end
    W-->>U: Close modal, show Toast
    loop Poll every 3s (up to 12x)
        W->>S: GET /api/resources
        S-->>W: Check if tags or aiDescription populated
    end
    W->>S: GET /api/interests/:id/related
    S-->>W: Toast related discovery count
```

### 2.1 Validation & Rollback Rules
- **Link:** Valid `http:` or `https:` URL required; duplicate URL check against existing `resources` prompts confirmation.
- **Image / PDF:** Must be in `allowedUploadTypes` and `≤ 25 MB`. If upload fails after `POST /api/resources`, client rolls back by calling `DELETE /api/resources/:id`.
- **Note:** Non-empty `noteBody` required.
- **Category:** `categoryId` required (inline creation supported via `POST /api/categories`).

---

## 3. Metadata Extraction Pipeline (`server/src/services/metadata.ts`)
1. **SSRF Guard:** `assertSafePublicUrl` blocks `localhost`, `.internal`, private/link-local IPs, and validates up to 4 redirects.
2. **Cache:** 24-hour `LRUCache` (1000 entries).
3. **Platform Fast-Paths:** X/Twitter (`publish.twitter.com/oembed`), YouTube (`youtube.com/oembed` + HTML meta), Instagram (`api.microlink.io`).
4. **Tier 1 (HTTP):** `safeFetch` (2 MB max) + Cheerio OG/Twitter/meta extraction; detects bot-walls.
5. **Tier 2 (Browser):** Playwright Chromium (`PQueue` concurrency 3, 15s timeout, blocks media/fonts/trackers).
6. **Fallback:** `fallbackTitleFromUrl` + `previewUnavailable: true`.

---

## 4. Vault PIN Business Logic (`server/src/routes/vault.ts`)
- **Setup:** Requires 4-character PIN when `user.vaultPin` is unset. Sets `hasVaultPin = true`.
- **Locking:** Any resource can be marked `locked: true`. Locked cards blur content and require `POST /api/vault/verify` before opening `ResourceDetail`.
- **Reset:** `POST /api/vault/reset` clears `user.vaultPin` and **permanently deletes all `locked: true` resources** for that user.
- **Security Note:** Currently, `server/src/routes/vault.ts` stores and compares `user.vaultPin` in plaintext.

---

## 5. Missions, Aging & Background Jobs

- **Status Progression:** `saved` → `reviewed` → `in_progress` → `applied` → `completed` (or `dormant` / `archived`).
- **Milestones:** Array of `{ id, text, completed }` updated via `PATCH /api/resources/:id`.
- **Cron Jobs:**
  1. **Trash Purge (`0 3 * * *`):** Permanently deletes up to 500 resources where `deletedAt <= now - 30 days` (plus Firebase Storage files).
  2. **Mission Aging (checked every minute, runs at 03:00 local):** Marks `"saved"` missions ≥ 90 days old and `"in_progress"` missions unviewed for ≥ 90 days as `"dormant"`.
  3. **Reminders (`* * * * *`):** Queries `remindAt <= now` (`deletedAt: null`), dispatches Web Push, and clears `remindAt = null`.
  4. **Daily Rediscovery Push (`0 11 * * *` and `0 19 * * *`):** Selects up to 1 overdue/due-today mission + 1 tiered rediscovery item (respecting cooldowns, CTR fatigue ≤ 10%, spaced repetition `[1,3,7,14,30,60,90]` days, and 30-day hibernation after 5 unclicked pushes), generates copy via OpenRouter, and logs `NotificationLedger`.

---

## 6. Known Implementation Quirks (Verified in Code)
1. **`intentType` UI vs. Schema Mismatch:** `shared/src/index.ts` defines `intentTypeSchema` as `["unclassified", "knowledge", "mission"]`, whereas `Library.tsx` filter options and `IntentBadge.tsx` reference `project`, `idea`, and `goal`.
2. **Reminder Ledger Schema:** `pushCron.ts` logs `tier: "reminder", selectionReason: "user_reminder"` to `NotificationLedger`, which falls outside its `Number`/enum schema (caught silently by `try/catch`).
