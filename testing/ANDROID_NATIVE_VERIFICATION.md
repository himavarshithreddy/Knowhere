# Android Native Device Verification (`SM-S911B`)

| Native Feature | Verification Method | Result | Notes / Action Needed |
| :--- | :--- | :---: | :--- |
| **Single-Profile (`User 0`) Install** | `adb shell dumpsys package app.knowhere.space` | **PASS** | `User 0: installed=true`; `User 10/95/150: installed=false` |
| **Share Sheet (`ACTION_SEND`)** | `adb am start` + `queryIntentActivities` + `ResourceFormSheet` | **PASS** | Routes `text/plain` URLs to Link tab |
| **Notification Channel & Posting** | `NotificationManager.activeNotifications` + `dumpsys notification` | **PASS** | `knowhere_reminders` channel (`mImportance=3`) |
| **Local Reminders (`ReminderWorker`)** | `TestListenableWorkerBuilder` on Galaxy S23 | **PASS** | Due fires once, future/deleted/locked/malformed skipped |
| **WorkManager Scheduling** | `adb shell dumpsys jobscheduler` | **PASS** | Registered for `app.knowhere.space` |
| **Google Sign-In** | Device UI tap (`Continue with Google`) | **BLOCKED** | `"No credentials available"` — add debug SHA-1 to Firebase Console (`knowhere-30ac9`) |
| **Remote FCM Push** | Code + manifest audit (`KnowhereMessagingService`) | **BLOCKED** | Requires `POST /api/push/fcm-register` on `server/` |
| **Hardware `BiometricPrompt`** | Device hardware check | **BLOCKED (Manual)** | Requires manual fingerprint/face tap on Galaxy S23 |
| **Launcher Home Widget** | `RandomResourceWidget.updateWidget` tested; launcher drag is manual | **PARTIAL / MANUAL** | Requires manual placement on Samsung One UI home screen |
