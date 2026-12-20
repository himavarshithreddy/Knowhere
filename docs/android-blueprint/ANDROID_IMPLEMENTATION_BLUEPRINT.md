# Native Android Implementation Blueprint

> **Goal:** Build a 100% native Android app (Kotlin + Jetpack Compose) that connects to the existing hosted Express backend and achieves full functional & visual parity with the Knowhere web application.

---

## 1. Recommended Architecture & Tech Stack

| Layer | Recommended Native Technology | Web Equivalent |
| :--- | :--- | :--- |
| **Language & Build** | Kotlin 2.x, Gradle KTS, Min SDK 26 (Android 8.0), Target SDK 35 | TypeScript |
| **UI Framework** | Jetpack Compose + Material 3 (`MaterialTheme` custom palette) | React 19 + CSS |
| **Architecture** | Clean Architecture + MVVM + UDF (`StateFlow` / `SharedFlow`) | Contexts (`AuthContext`, `DataContext`) |
| **DI** | Hilt (Dagger) | React Context Providers |
| **Navigation** | Navigation Compose (type-safe routes) + `ModalBottomSheet` | React Router v7 + CSS bottom sheet |
| **Networking** | OkHttp + Retrofit (or Ktor Client) + `kotlinx.serialization` + Persistent `CookieJar` | `fetch` (`credentials: "include"`) + `XMLHttpRequest` |
| **Local Cache / Offline** | Room DB + DataStore (Preferences for theme, last category, density) | `localStorage` + Workbox cache |
| **Images & PDFs** | Coil 3 (with OkHttp cookie interceptor for `/api/files/*`) + Android `PdfRenderer` / Intent viewer | `<img>` + `<object>` |
| **Auth** | Credential Manager / Firebase Auth Android SDK (Google Sign-In & Email Link) | Firebase Web SDK |
| **Background / Notifications** | `WorkManager` + FCM (or local `AlarmManager` / `WorkManager` for reminders) | `sw.ts` + `web-push` |

---

## 2. Module & Package Structure

```text
app/
├── data/
│   ├── remote/        # Retrofit/Ktor APIs, CookieJar, AuthInterceptor, DTOs
│   ├── local/         # Room Entities/DAOs (Resource, Category), DataStore
│   └── repository/    # AuthRepository, ResourceRepository, CategoryRepository, VaultRepository
├── domain/
│   └── model/         # Clean Kotlin domain models matching shared/src/index.ts
├── ui/
│   ├── theme/         # Color.kt, Type.kt (Nippo + IBM Plex Mono), Shape.kt, Theme.kt
│   ├── components/    # ResourceCard, MissionCard, VaultPinInput, StatusProgression, etc.
│   ├── navigation/    # NavGraph, BottomBar (5 tabs), Drawer/Modal sheets
│   └── screens/       # Enter, Recover, Dashboard, Missions, Library, Settings
└── worker/            # ReminderWorker, SyncWorker, ShareReceiverActivity (ACTION_SEND)
```

---

## 3. Critical Native Translations & Adaptations

### 3.1 Session Cookie Persistence (`token`)
- The Express server authenticates via an `httpOnly` cookie (`token`).
- **Action:** Configure OkHttp with a persistent `CookieJar` (backed by `EncryptedSharedPreferences` / DataStore) so `POST /api/auth/session` and `POST /api/auth/coords/enter` cookies are automatically sent on all Retrofit calls and Coil image loads (`/api/files/*`).

### 3.2 Visual Identity (Three.js & Canvas → Native Compose)
- **Web:** Uses Three.js `CosmicScene` on `Enter` and 2D `<canvas>` starfield in `WorkspaceAmbient`.
- **Android Recommendation:** Replace Three.js on `Enter` with a lightweight, GPU-friendly **Jetpack Compose `Canvas`** starfield/nebula animation (or AGSL `RuntimeShader` on Android 13+ with `Canvas` fallback). This avoids WebView/Filament overhead while preserving the exact `#10141d` / `#d89b4a` cosmic aesthetic.

### 3.3 Native Android Superpowers (Beyond Web)
- **Android Share Sheet (`ACTION_SEND`):** Register an intent-filter in `AndroidManifest.xml` for `text/plain`, `image/*`, and `application/pdf` so users can share links/files from any app directly into `ResourceForm`.
- **Deep Links:** Handle `knowhere.space/recover?mode=beacon` via App Links for seamless Coords email recovery.
- **Haptics:** Map `ToastContext`'s `navigator.vibrate` to `HapticFeedbackType` / `VibrationEffect`.

### 3.4 Push Notifications Gap
- The current server uses **VAPID Web Push** (`pushSubscriptions`).
- **Options:**
  1. *(Recommended)* Add `POST /api/push/fcm-register` on `server/` and dispatch via `firebase-admin` `messaging().send(...)` in `pushCron.ts`.
  2. *(Zero-server-change)* Schedule local notifications via `WorkManager` for `remindAt` timestamps and poll `/api/rediscovery/dashboard` periodically.

---

## 4. Phased Implementation Plan

1. **Phase 1 — Foundation:** Project setup, Hilt, OkHttp + `PersistentCookieJar`, Retrofit DTOs, Design System (`Theme.kt`, Nippo & IBM Plex Mono fonts).
2. **Phase 2 — Auth & Onboarding:** `EnterScreen` (Coords + Google Credential Manager), `RecoverScreen` (App Link).
3. **Phase 3 — Core Workspace:** Bottom Nav Shell, `LibraryScreen` (Clusters, Filters, Search, Grid/List/Detail), `ResourceFormBottomSheet` (Link metadata, File upload progress), `ResourceDetailScreen`.
4. **Phase 4 — Missions, Dashboard & Vault:** `DashboardScreen` (Intelligence, Transmissions, InterestMap, BrokenPromises, Opportunities), `MissionsScreen` & `MissionDetailScreen`, `VaultPinModal`.
5. **Phase 5 — Settings, Share Sheet & Polish:** `SettingsScreen`, `ACTION_SEND` Share Sheet receiver, Room offline cache, notifications, and QA against `FEATURE_PARITY_CHECKLIST.md`.
