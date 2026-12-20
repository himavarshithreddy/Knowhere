# Security Audit Report

| Area | Finding / Verification | Status |
| :--- | :--- | :---: |
| **Android Backup (`allowBackup`)** | Found `android:allowBackup="true"` in `AndroidManifest.xml` during QA Iteration 3; **fixed to `android:allowBackup="false"`** so `knowhere_cookies` and `knowhere_offline.db` are not exported via ADB/cloud backup. | **FIXED** |
| **HTTPS Enforcement** | `API_BASE_URL` uses `https://theknowhere.space/`; Android 9+ blocks cleartext HTTP by default. | **PASS** |
| **OkHttp Logging** | `HttpLoggingInterceptor` is `BASIC` only in `BuildConfig.DEBUG` and `NONE` in release. | **PASS** |
| **Logcat Leak Scan** | Scanned `adb logcat` for `vaultPin`, `jwtSecret`, `password=`: zero leaks found. | **PASS** |
| **Widget Locked-Item Isolation** | `RandomResourceWidget` explicitly filters `!it.locked` before selecting a resource. | **PASS** |
| **Reminder Notification Privacy** | `ReminderWorker` explicitly skips `res.locked` items so Vault titles never appear in OS notifications. | **PASS** |
| **Server Vault PIN Hashing** | `server/src/routes/vault.ts` stores `vaultPin` in plaintext (server-side finding `BUG-003`). | **OPEN (Server)** |
