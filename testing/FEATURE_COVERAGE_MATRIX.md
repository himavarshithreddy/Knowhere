# Feature Coverage Matrix

| Original Feature | Native Android Implementation | Test Cases | Status | Evidence |
| :--- | :--- | :--- | :--- | :--- |
| Coords (`AA-0000`) Login & Suggestions | `AuthRepository`, `EnterScreen` | `AUTH-001`..`AUTH-006` | **PASS** | `AuthAndCoordsValidationTest`, `enter_clean.png` |
| Google Sign-In | `AuthRepository.signInWithGoogle` | `AUTH-007` | **BLOCKED (BUG-001)** | `enter_clean.png` (`"No credentials available"`) |
| Coords Recovery (`/recover`) | `RecoverScreen`, `MainActivity` | `AUTH-008`..`AUTH-010` | **PASS (UI/Intent)** | `ComposeUiExhaustiveTest` |
| Resource Capture (Link/Note/Image/PDF) | `ResourceFormSheet`, `DataRepository` | `SAVE-001`..`SAVE-006` | **PASS (UI/Contract)** | `ComposeUiExhaustiveTest`, `KnowhereApiContractTest` |
| Library, Search, Filters, Views | `LibraryScreen`, `ResourceCard` | `UI-001`..`UI-006` | **PASS** | `ComposeUiExhaustiveTest`, `ComposeUiScreensTest` |
| Resource Detail & Inline Edits | `ResourceDetailSheet` | `UI-007`..`UI-009` | **PASS** | `ComposeUiExhaustiveTest` |
| Missions & Milestones | `MissionsScreen`, `MissionDetailSheet` | `UI-010`..`UI-012` | **PASS** | `ComposeUiExhaustiveTest`, `ComposeUiScreensTest` |
| Dashboard (AI, Transmissions, Interests) | `DashboardScreen` | `API-008`, `UI-013` | **PASS (Contract)** | `ApiModelsAndSerializationTest`, `KnowhereApiContractTest` |
| Offline SQLite & Sync Queue | `OfflineDatabase`, `SyncWorker` | `DB-001`..`DB-006`, `SYNC-001` | **PASS** | `OfflineDatabaseExhaustiveTest`, `jobscheduler.txt` |
| Local Reminders & Channels | `ReminderWorker` | `NOTIF-001`..`NOTIF-003` | **PASS** | `NotificationAndShareExhaustiveTest`, `notification_dump.txt` |
| Remote FCM Push | `KnowhereMessagingService` | `NOTIF-004` | **BLOCKED (BUG-002)** | Server lacks `/api/push/fcm-register` |
| Share Sheet (`ACTION_SEND`) | `MainActivity`, `ResourceFormSheet` | `SHARE-001`..`SHARE-003` | **PASS** | `NotificationAndShareExhaustiveTest`, `ComposeUiExhaustiveTest`, `adb am start` |
| Home Screen Widget | `RandomResourceWidget` | `WIDGET-001`..`WIDGET-003` | **PASS** | `NotificationAndShareExhaustiveTest`, `OfflineAndNativeFeaturesTest` |
| Vault PIN & Biometrics | `VaultPinDialog`, `ResourceDetailSheet` | `PIN-001`..`PIN-003`, `BIO-001` | **PASS (PIN) / BLOCKED (Bio Hardware)** | `ComposeUiScreensTest` (BiometricPrompt requires manual finger tap) |
| Settings, Clusters, Export, Updater | `SettingsScreen`, `UpdateManager` | `SET-001`..`SET-004` | **PASS** | `ComposeUiExhaustiveTest`, `KnowhereApiContractTest` |
| Dark/Light Theme & Splash/Icon | `KnowhereTheme`, `ic_launcher_*` | `UI-014`..`UI-016` | **PASS** | `enter_clean.png`, `enter_light.png` |
