# Final QA & Test Report (Iteration 2 — Reconciled)

## 1. Reconciled Execution Summary

All counts below reconcile 1:1 with [test-inventory.json](file:///s:/Code/Projects/Knowhere/testing/test-inventory.json) and [test-inventory.csv](file:///s:/Code/Projects/Knowhere/testing/test-inventory.csv):

| Category | Executed / Tracked | PASS | FAIL | BLOCKED |
| :--- | :---: | :---: | :---: | :---: |
| **JVM Unit Tests (`testDebugUnitTest`)** | **25** | 25 | 0 | 0 |
| **On-Device Instrumented Tests (`am instrument` on Galaxy S23)** | **37** | 37 | 0 | 0 |
| **Device-Level ADB & Visual Checks** | **5** | 5 | 0 | 0 |
| **Blocked Manual / External Config Checks** | **3** | 0 | 0 | 3 |
| **GRAND TOTAL** | **70** | **67** | **0** | **3** |

### Breakdown by Automated Test Suite
- **Unit Suites (25):**
  - `ApiModelsAndSerializationTest`: 3
  - `AuthAndCoordsValidationTest`: 4
  - `KnowhereApiContractTest`: 3
  - `ApiEndpointsExhaustiveTest`: 11
  - `DisplayHelpersAndSerializationEdgeTest`: 4
- **Instrumented Suites on Galaxy S23 (37):**
  - `AllScreensAtomicUiTest`: 6
  - `ComposeUiExhaustiveTest`: 6
  - `ComposeUiScreensTest`: 4
  - `CookieAndThemePersistenceTest`: 4
  - `NotificationAndShareExhaustiveTest`: 4
  - `OfflineAndNativeFeaturesTest`: 4
  - `OfflineDatabaseExhaustiveTest`: 5
  - `SyncAndReminderWorkerTest`: 4 (`TestListenableWorkerBuilder` real execution)

## 2. Defects Found & Resolved During QA Iteration 2
- **Fixed:** `NotificationAndShareExhaustiveTest.showReminderNotification_postsActiveOsNotificationWhenPermitted` initially failed because `NotificationManager.notify` is asynchronous over Binder and `POST_NOTIFICATIONS` needed explicit runtime grant for the test run; added Binder polling and `pm grant --user 0`, then re-ran to `OK (37 tests)`.
- **Open Blocked Items (3):**
  1. **Google Sign-In (`BUG-001`):** Debug APK SHA-1 must be added to Firebase Console (`knowhere-30ac9`).
  2. **Remote FCM Push (`BUG-002`):** `server/src/routes/push.ts` needs `POST /api/push/fcm-register`.
  3. **Hardware `BiometricPrompt`:** Requires manual fingerprint/face tap on your Galaxy S23.
