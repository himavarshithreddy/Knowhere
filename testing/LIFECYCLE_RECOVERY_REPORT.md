# Lifecycle & Recovery Report

| Scenario | Test / ADB Command | Observed Result | Status |
| :--- | :--- | :--- | :---: |
| **Force-Stop + Cold Relaunch** | Toggle Light Mode → `adb shell am force-stop app.knowhere.space` → relaunch `--user 0` | Theme preference restored from DataStore (`lifecycle_after_forcestop.png`); fresh Coords fetched | **PASS** |
| **DB Reopen Persistence** | `OfflineDatabaseExhaustiveTest.pendingMutations_maintainFifoOrderAcrossDbReopen` | `CREATE`/`UPDATE`/`DELETE` queue preserved in exact FIFO order | **PASS** |
| **Cookie Persistence** | `OfflineAndNativeFeaturesTest.persistentCookieJar_savesLoadsAndClearsSessionCookie` | `token` cookie persisted in `SharedPreferences` and cleared on logout | **PASS** |
| **Offline Save + Retry** | `SyncAndDatabaseStressTest.syncWorker_partialQueueAndUnauthenticatedCreate_returnsRetryWithoutDroppingMutation` | Failed mutation preserved in `pending_mutations` with `Result.retry()` | **PASS** |
| **Notification Permission** | `POST_NOTIFICATIONS` granted via `pm grant --user 0` & system prompt | Active notifications posted to `NotificationManager` | **PASS** |
