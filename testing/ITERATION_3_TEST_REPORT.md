# QA Iteration 3 — Summary Report

## 1. What Iteration 3 Verified Beyond Unit Tests
1. **Real Hosted Backend (`https://theknowhere.space`):** Verified 9 live endpoints (`/api/health`, `/api/auth/coords/suggestions`, `/api/auth/me` 401, `/api/resources` 401, `/api/categories` 401, `/api/rediscovery/dashboard` 401, `/api/vault/verify` 401, `/api/auth/coords/enter` 400, `/.well-known/oauth-protected-resource` 200).
2. **100 / 500 / 1,000-Record Stress Tests (`SyncAndDatabaseStressTest`):** All 4 stress tests passed on the Galaxy S23 (`2.127s`), confirming `127 ms` insert / `155 ms` read for 1,000 records, 4-thread concurrent write safety, and zero mutation loss on `SyncWorker` retry.
3. **Security Hardening:** Caught and fixed `android:allowBackup="true"` → `android:allowBackup="false"` in `AndroidManifest.xml`; verified zero `vaultPin`/token leaks in `logcat` and Vault exclusion from Widget & Reminders.
4. **Lifecycle & Visual Regression:** Verified `am force-stop` DataStore persistence (`lifecycle_after_forcestop.png`) and `Recover` mode (`enter_recover_mode.png`).

## 2. Reconciled Totals (Including Iteration 3)
- **Automated Unit Tests:** **25 / 25 PASS**
- **Automated Instrumented Tests (Galaxy S23):** **41 / 41 PASS** (37 from Iteration 2 + 4 new stress tests in `SyncAndDatabaseStressTest`)
- **Live Backend & ADB/Visual Checks:** **16 PASS** (9 live backend checks + 7 device/visual checks)
- **Blocked (External Config / Manual):** **3** (Google Sign-In debug SHA-1, Remote FCM server endpoint, Hardware `BiometricPrompt` / Launcher Widget manual tap)
