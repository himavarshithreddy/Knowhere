# Master Test Case Matrix

| Test Case ID | Module | Test Scenario | Preconditions | Test Data | Expected Result | Actual Result | Status | Evidence | Severity | Automation |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `AUTH-001` | Auth | Coords input auto-formatting | None | `"ab1234"`, `"a b!@#1234extra"` | Formatted as `"AB-1234"` | Matched `"AB-1234"` | **PASS** | `AuthAndCoordsValidationTest` | High | Automated |
| `AUTH-002` | Auth | Coords regex validation | None | Valid `"AB-1234"`, invalid `"12-3456"` | Valid true, invalid false | Passed | **PASS** | `AuthAndCoordsValidationTest` | High | Automated |
| `AUTH-003` | Auth | Email format validation | None | Valid & malformed emails | Rejects empty/malformed | Passed | **PASS** | `AuthAndCoordsValidationTest` | High | Automated |
| `AUTH-004` | Auth | Live Coords suggestions fetch | Network | `count=4` | 4 chips rendered (`AK-4144`, etc.) | 4 live chips rendered | **PASS** | `enter_clean.png` | High | Device-level |
| `AUTH-005` | Auth | Enter button disabled when Coords incomplete | `EnterScreen` | `""` | `Enter` button disabled | Disabled | **PASS** | `ComposeUiExhaustiveTest` | Medium | Automated |
| `AUTH-006` | Auth | Forgot Coords → Recover toggle & Back | `EnterScreen` | Clicks | Switches to Recover form & back | Passed | **PASS** | `ComposeUiExhaustiveTest` | Medium | Automated |
| `AUTH-007` | Auth | Google Sign-In via Credential Manager | Debug build | Tap button | Google account picker | `"No credentials available"` (missing debug SHA-1) | **BLOCKED** | `enter_clean.png` (`BUG-001`) | Medium | Device-level |
| `AUTH-008` | Auth | Cookie persistence (`token`) | App context | `token=jwt_test_value` | Saved, loaded, cleared | Passed | **PASS** | `OfflineAndNativeFeaturesTest` | Critical | Automated |
| `API-001` | API | `/api/health`, `/api/auth/session`, `/api/auth/coords/enter` | `MockWebServer` | Valid JSON | Expected HTTP methods/paths/DTOs | Passed | **PASS** | `KnowhereApiContractTest` | Critical | Automated |
| `API-002` | API | Resources, Categories, Vault, Export contracts | `MockWebServer` | Valid JSON | Expected HTTP methods/paths/DTOs | Passed | **PASS** | `KnowhereApiContractTest` | Critical | Automated |
| `API-003` | API | 401, 409, 500 error handling | `MockWebServer` | HTTP 401/409/500 | Throws failure cleanly | Passed | **PASS** | `KnowhereApiContractTest` | High | Automated |
| `API-004` | API | DTO unknown-key tolerance & deserialization | JSON payloads | `ResourceDto`, `DashboardResponseDto`, `AuthMeResponse` | Decodes without crash | Passed | **PASS** | `ApiModelsAndSerializationTest` | High | Automated |
| `DB-001` | Database | Bulk insert 200 resources | Clean DB | 200 items | All 200 persisted | 200 read back | **PASS** | `OfflineDatabaseExhaustiveTest` | High | Automated |
| `DB-002` | Database | Unicode, emojis, SQL/XSS strings | Clean DB | `"🚀 日本語 'quotes'"` | Exact round-trip | Exact match | **PASS** | `OfflineDatabaseExhaustiveTest` | High | Automated |
| `DB-003` | Database | Duplicate upsert replacement | Clean DB | `dup_1` V1 → V2 | 1 row with `"V2"` | 1 row `"V2"` | **PASS** | `OfflineDatabaseExhaustiveTest` | High | Automated |
| `DB-004` | Database | Mutation queue FIFO across DB reopen | Clean DB | `CREATE`, `UPDATE`, `DELETE` | Preserved in order | Passed | **PASS** | `OfflineDatabaseExhaustiveTest` | Critical | Automated |
| `DB-005` | Database | Category order sorting | Clean DB | Order 2, 0, 1 | Sorted 0, 1, 2 | Passed | **PASS** | `OfflineDatabaseExhaustiveTest` | Medium | Automated |
| `SYNC-001` | Sync | WorkManager job registration | App launch | `dumpsys jobscheduler` | Job registered for `app.knowhere.space` | Registered | **PASS** | `jobscheduler.txt` | High | Device-level |
| `NOTIF-001` | Notifications | Channel creation & importance | App context | `knowhere_reminders` | Importance DEFAULT (3) | Verified in OS & test | **PASS** | `NotificationAndShareExhaustiveTest`, `notification_dump.txt` | High | Automated |
| `NOTIF-002` | Notifications | Active notification posting | Channel created | `notif_test_1` | Posted in `NotificationManager` | Verified | **PASS** | `NotificationAndShareExhaustiveTest` | High | Automated |
| `NOTIF-003` | Notifications | Runtime `POST_NOTIFICATIONS` prompt | Android 17 | Launch app | System dialog shown & granted | Granted | **PASS** | `enter_screen.png` | High | Device-level |
| `NOTIF-004` | Notifications | Remote FCM delivery | `KnowhereMessagingService` | FCM payload | Requires server `/api/push/fcm-register` | Blocked on backend | **BLOCKED** | `BUG-002` | High | Manual |
| `SHARE-001` | Sharing | `ACTION_SEND` intent resolution | Installed APK | `text/plain` URL | Resolves to `MainActivity` | Resolved | **PASS** | `NotificationAndShareExhaustiveTest` | High | Automated |
| `SHARE-002` | Sharing | `ACTION_SEND` live delivery via ADB | Running app | `https://example.com` | Delivered to `MainActivity`, no crash | Delivered (`pid 11111`) | **PASS** | `adb am start` | High | Device-level |
| `SHARE-003` | Sharing | `ResourceFormSheet` pre-fills shared URL | `SharedPayload` | `https://theknowhere.space/docs` | Opens Link tab with URL | Displayed | **PASS** | `ComposeUiExhaustiveTest` | High | Automated |
| `WIDGET-001` | Widget | Empty & locked-only DB handling | `AppWidgetManager` | Locked resource | No crash, excludes locked | Passed | **PASS** | `NotificationAndShareExhaustiveTest` | High | Automated |
| `WIDGET-002` | Widget | Populated DB widget update | `AppWidgetManager` | Unlocked resource | Updates `RemoteViews` | Passed | **PASS** | `OfflineAndNativeFeaturesTest` | High | Automated |
| `PIN-001` | Vault | `VaultPinDialog` setup UI | Compose rule | Setup mode | Renders title, Save PIN, Cancel | Displayed | **PASS** | `ComposeUiScreensTest` | Critical | Automated |
| `BIO-001` | Vault | `BiometricPrompt` hardware unlock | Physical phone | Finger/Face | Prompts user | Requires manual finger tap | **BLOCKED** | Manual intervention needed | High | Manual |
| `UI-001` | UI | Dark & Light themes on Galaxy S23 | Physical phone | Toggle theme | `#10141D` & `#E8DFC8` palettes | Verified visually | **PASS** | `enter_clean.png`, `enter_light.png` | Medium | Device-level |
| `UI-002` | UI | `ResourceCard` unlocked & locked Vault | Compose rule | 2 cards | Shows title, `"Vault"`, `"Locked discovery"` | Displayed | **PASS** | `ComposeUiScreensTest` | High | Automated |
| `UI-003` | UI | `LibraryScreen` Clusters, All, Search | Compose rule | `"Kotlin"` | Filters to matching card | Displayed | **PASS** | `ComposeUiScreensTest` | High | Automated |
| `UI-004` | UI | `MissionsScreen` tabs & milestones | Compose rule | Active mission | Shows `Active (1)`, `1/2 milestones`, due date | Displayed | **PASS** | `ComposeUiScreensTest` | High | Automated |
| `UI-005` | UI | `ResourceDetailSheet` AI summary & tags | Compose rule | Note resource | Shows views, AI summary, `#tags` | Displayed | **PASS** | `ComposeUiExhaustiveTest` | High | Automated |
| `UI-006` | UI | `SettingsScreen` Account, Vault, Export, Updater | Compose rule | Coords user | All cards reachable & enabled | Displayed | **PASS** | `ComposeUiExhaustiveTest` | High | Automated |
