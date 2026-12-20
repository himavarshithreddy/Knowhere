# Bugs & Defects Log

| ID | Severity | Module | Summary & Root Cause | Status |
| :--- | :--- | :--- | :--- | :--- |
| **BUG-001** | Medium | Auth / Google Sign-In | Tapping **Continue with Google** on the debug build returns `"No credentials available"` from Android Credential Manager when the debug APK SHA-1 fingerprint is not registered in Firebase Console (`knowhere-30ac9`) or no Google account credential is available for the debug signature. | **Open (Config)** — Add debug/release SHA-1 in Firebase Console. |
| **BUG-002** | High | Push / Backend | `KnowhereMessagingService` (`FirebaseMessagingService`) is implemented in `android/`, but `server/src/routes/push.ts` only supports browser VAPID Web Push and lacks an FCM token registration endpoint (`POST /api/push/fcm-register`). | **Open (Backend)** — Local `ReminderWorker` works; remote FCM is blocked on server. |
| **BUG-003** | Medium | Security / Server | `server/src/routes/vault.ts` stores and compares `user.vaultPin` in plaintext rather than hashing with `bcryptjs`. | **Open (Server)** — Documented for backend hardening. |
| **BUG-004** | Low | Build / Kotlin | Compiler warnings: `ResourceCard.kt:54` unnecessary safe call on `ExtractedMetadataDto`; `Theme.kt:135-136` deprecated `statusBarColor`/`navigationBarColor` in API 35+. | **Open (Cleanup)** |
| **BUG-005** | Low | QA / UI Scroll | `ComposeUiExhaustiveTest` initially failed on `ResourceFormSheet` (`Save Discovery`) and `SettingsScreen` (`Check for Updates`) because they sit below the initial viewport fold; verified both are reachable via scroll. | **Fixed in Test** |
