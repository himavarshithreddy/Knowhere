# Test Strategy

## 1. Scope & Inventory Cross-Reference
Testing covers every implemented module in `android/app/src/main/kotlin/app/knowhere/space/`:
- **Auth & Onboarding:** `AuthRepository`, `EnterScreen`, `RecoverScreen`, `PersistentCookieJar`
- **Core Workspace & Library:** `WorkspaceShell`, `LibraryScreen`, `ResourceCard`, `ResourceFormSheet`, `ResourceDetailSheet`
- **Dashboard & Missions:** `DashboardScreen`, `MissionsScreen`, `MissionDetailSheet`
- **Vault & Biometrics:** `VaultPinDialog` (`BiometricPrompt` + 4-digit PIN)
- **Offline DB & Sync:** `OfflineDatabase` (`SQLiteOpenHelper`), `DataRepository`, `SyncWorker`
- **Native Android:** `ReminderWorker`, `KnowhereMessagingService`, `RandomResourceWidget`, `ACTION_SEND` Share Sheet, `UpdateManager`, `ThemePreferences`, `CosmicBackground`

### Documented Features Not Yet Implemented (Tracked Separately)
- None of the core features in `FEATURE_PARITY_CHECKLIST.md` are skipped; however, **FCM remote token registration** on `server/` (`POST /api/push/fcm-register`) and **release `.p12` signing** are backend/build-config dependencies and are tracked as `BLOCKED` / `NOT APPLICABLE` where appropriate.

## 2. Test Levels & Frameworks
1. **JVM Unit Tests (`app/src/test/`):** JUnit 4, `kotlinx-coroutines-test`, OkHttp `MockWebServer` (API contracts, DTO serialization, Coords/email validation, search/filter/sort logic).
2. **On-Device Instrumented Tests (`app/src/androidTest/`):** AndroidX Test (`AndroidJUnit4`), Compose UI Testing (`createComposeRule`), real `OfflineDatabase`, real `NotificationManager`, real `AppWidgetManager`, real `PersistentCookieJar`.
3. **Device / OS-Level ADB Verification:** `adb shell dumpsys package`, `dumpsys notification`, `dumpsys jobscheduler`, `dumpsys meminfo`, `am start` (`ACTION_SEND`, deep links), `logcat`, and `android screen capture` + `android layout`.

## 3. Severity Definitions
- **Critical:** Crash, data loss, auth bypass, or Vault data exposure.
- **High:** Core workflow broken (save, sync, login, share sheet, widget tap).
- **Medium:** Non-blocking UI/UX defect, misleading error message, or degraded offline feedback.
- **Low:** Minor visual alignment, typography, or deprecation warning.
