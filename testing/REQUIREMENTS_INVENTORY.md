# Requirements Inventory & Traceability

Every independently testable requirement in the Knowhere native Android app is assigned a unique ID.

## A. Authentication & Session (`AUTH-REQ-*`)
- `AUTH-REQ-001`: Format Coords input to uppercase `AA-0000` (`formatCoordsInput`)
- `AUTH-REQ-002`: Validate Coords against `^[A-Z]{2}-\d{4}$`
- `AUTH-REQ-003`: Validate email format before recovery/registration
- `AUTH-REQ-004`: Persist `httpOnly` `token` cookie across requests (`PersistentCookieJar`)
- `AUTH-REQ-005`: Evict expired cookies & isolate by host/path
- `AUTH-REQ-006`: Clear all cookies on logout
- `AUTH-REQ-007`: Fetch suggested Coords (`GET /api/auth/coords/suggestions`)
- `AUTH-REQ-008`: Enter with existing Coords (`POST /api/auth/coords/enter`)
- `AUTH-REQ-009`: Handle `needsEmail: true` for unclaimed Coords
- `AUTH-REQ-010`: Request Coords recovery email (`POST /api/auth/coords/recover/prepare`)
- `AUTH-REQ-011`: Complete Coords recovery via `/recover` App Link
- `AUTH-REQ-012`: Google Sign-In via Credential Manager + Firebase (`BLOCKED` on debug SHA-1)

## B. API Contracts & Error Handling (`API-REQ-*`)
- `API-REQ-001`..`API-REQ-028`: Every endpoint on `KnowhereApi` (health, auth, me, categories, resources, metadata, stats, interests, rediscovery, vault, export, account) for 2xx success + 4xx/5xx/malformed JSON errors.

## C. Offline Database & Persistence (`DB-REQ-*`)
- `DB-REQ-001`: Initialize SQLite tables (`categories`, `resources`, `pending_mutations`)
- `DB-REQ-002`: Empty DB reads return empty lists without error
- `DB-REQ-003`: Insert & replace categories sorted by `order_idx`
- `DB-REQ-004`: Upsert & replace resources ordered by `created_at DESC`
- `DB-REQ-005`: Duplicate resource upsert overwrites without duplicating
- `DB-REQ-006`: Preserve Unicode, emojis, newlines, and SQL/HTML special chars
- `DB-REQ-007`: Bulk insert/read 500+ resources cleanly
- `DB-REQ-008`: Thread-safe concurrent reads and writes
- `DB-REQ-009`: Enqueue `CREATE`/`UPDATE`/`DELETE` mutations in FIFO order
- `DB-REQ-010`: Persist data and mutation queue across `OfflineDatabase` reopen
- `DB-REQ-011`: `clearAll()` wipes all 3 tables on logout/account delete

## D. Background Sync (`SYNC-REQ-*`)
- `SYNC-REQ-001`: `SyncWorker` succeeds immediately when queue is empty
- `SYNC-REQ-002`: `SyncWorker` replays `CREATE` mutation and deletes from queue
- `SYNC-REQ-003`: `SyncWorker` replays `UPDATE` mutation for synced resource IDs
- `SYNC-REQ-004`: `SyncWorker` skips `UPDATE`/`DELETE` for `local_` IDs safely
- `SYNC-REQ-005`: `SyncWorker` returns `Result.retry()` on HTTP 500 / network error and preserves mutation
- `SYNC-REQ-006`: `SyncWorker` schedules with `NetworkType.CONNECTED` in OS JobScheduler

## E. Notifications & Reminders (`NOTIF-REQ-*`, `REM-REQ-*`)
- `NOTIF-REQ-001`: Create `knowhere_reminders` channel with `IMPORTANCE_DEFAULT`
- `NOTIF-REQ-002`: Post active notification with title, body, and `EXTRA_RESOURCE_ID`
- `NOTIF-REQ-003`: Request `POST_NOTIFICATIONS` on Android 13+
- `NOTIF-REQ-004`: Remote FCM delivery (`KnowhereMessagingService` — `BLOCKED` on server endpoint)
- `REM-REQ-001`: `ReminderWorker` fires notification for due `remindAt <= now`
- `REM-REQ-002`: `ReminderWorker` ignores future `remindAt > now`
- `REM-REQ-003`: `ReminderWorker` ignores trashed (`deletedAt != null`) and locked (`locked == true`) items
- `REM-REQ-004`: `ReminderWorker` prevents duplicate notifications for the same `(id, remindAt)`
- `REM-REQ-005`: `ReminderWorker` handles malformed `remindAt` strings without crashing

## F. Sharing, Widget, Vault & UI (`SHARE-REQ-*`, `WIDGET-REQ-*`, `VAULT-REQ-*`, `UI-REQ-*`)
- `SHARE-REQ-001`..`004`: `ACTION_SEND` `text/plain`, `image/*`, `application/pdf`, and `ResourceFormSheet` prefill
- `WIDGET-REQ-001`..`004`: `RandomResourceWidget` empty, populated, locked-exclusion, explicit-package `PendingIntent`
- `VAULT-REQ-001`..`006`: `VaultPinDialog` setup, verify, non-digit filter, 4-digit cap, add/remove lock prompt, `BiometricPrompt`
- `UI-REQ-001`..`025`: All screens (`Enter`, `Recover`, `Dashboard`, `Missions`, `Library`, `Favorites`, `Archive`, `Trash`, `Settings`), sheets (`ResourceForm`, `ResourceDetail`, `MissionDetail`), `ThemePreferences` persistence, and Dark/Light visual parity.
