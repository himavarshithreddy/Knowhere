<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="web/public/logo-square-transparent.svg">
    <img alt="Knowhere Logo" src="web/public/logo-square.svg" width="112" height="112">
  </picture>
  <h1>Knowhere</h1>
  <p><b>Save what matters. Remember it when it counts.</b></p>
  <p>Your private second brain for links, Reels, YouTube videos, notes, images, and PDFs — synced across Web, native Android, and ChatGPT / Claude.</p>
  <p>
    <a href="#why-knowhere">Why Knowhere</a> •
    <a href="#what-you-can-do">Features</a> •
    <a href="#works-wherever-you-are">Platforms</a> •
    <a href="#how-it-works">How It Works</a> •
    <a href="#self-hosting--development">Self-Hosting</a>
  </p>
</div>

---

## Why Knowhere?

You find a great DSA playlist on YouTube, a useful Instagram Reel, or an insightful article — you save it for later, and **never look at it again**. Next time you need it, you go back to ChatGPT or Google and search from scratch.

**Knowhere fixes that.**

It captures anything in one tap, understands what's actually inside it (even spoken words inside videos and Reels), organizes it automatically, and **brings it back to you** — through smart reminders, your home screen, and directly inside **ChatGPT** and **Claude** when you ask about that topic later.

---

## What You Can Do

### Save Anything in 1 Second
Drop links, quick notes, images, or PDFs. On Android, share directly from **Instagram, YouTube, or Chrome** — Knowhere pops up as a lightweight overlay right over the app you're in, saves it, and puts you right back where you were.

### Understands Videos & Reels Automatically
Links aren't just stored as raw URLs. Knowhere extracts metadata and transcribes spoken content from **YouTube videos** and **Instagram Reels** in the background, turning them into rich summaries, topic tags, and semantic embeddings.

### Ask ChatGPT or Claude — With Contextual Recall
Connect Knowhere to **ChatGPT** or **Claude** via MCP. Using query rewriting, calibrated hybrid search (Atlas Vector + keyword scoring), and relevance filtering, your AI assistant surfaces genuinely relevant memories from your library when your conversation connects to what you've saved—without interrupting casual chat.

### Intelligent Rediscovery & Timezone-Aware Reminders
Instead of random picks, Knowhere's rediscovery engine combines **search activity across Web, Android, and ChatGPT**, **active stalled missions**, **engagement feedback** (opened vs. dismissed notifications), and your **local timezone** to bring back what matters—while honoring explicit user-set reminders (`Tonight`, `Tomorrow`, `2 Days`) separately.

### Turn Saves into Missions
Mark any discovery as an active **Mission** with milestones and target dates so important goals don't turn into forgotten bookmarks.

### Private Vault Protection
Lock sensitive notes, documents, or personal discoveries behind a **4-digit Vault PIN** and **Fingerprint / Face Biometrics**. Vault items stay hidden from widgets, notifications, rediscovery, and external AI tools.

### Passkey-Protected "Coords" & Google Linking
Enter your space with a unique 6-character **Coords** code (e.g., `AB-1234`) protected by **Passkeys** (WebAuthn + Android Credential Manager) with optional email recovery, or sign in with **Google**—and even link your Google account to your Coords space in Settings so both open the same library.

---

## Works Wherever You Are

| Surface | Experience |
|---|---|
| **Web App (PWA)** | Full Cosmic Slate & Parchment workspace with Dashboard, Missions, Library, Favorites, Archive, Trash, and Web Push reminders. |
| **Native Android App** | Translucent 75% Share Sheet overlay, Direct Share shortcuts, Credential Manager Passkeys, Biometric + PIN Vault, Smart Rediscovery Home Widget, Offline SQLite + auto-sync, Export (JSON/CSV), and FCM push notifications. |
| **ChatGPT & Claude (MCP)** | OAuth 2.1 connected second-brain tools (`search`, `fetch`, `save_resource`, `update_resource`, `delete_resource`) with a custom dark-themed memory card widget. |

---

## How It Works

1. **Dock at Your Coords:** Sign in with Google or claim a unique 6-character Coords code (`AB-1234`).
2. **Capture Effortlessly:** Share a Reel, video, link, note, image, or PDF from your phone or browser.
3. **Auto-Organize & Enrich:** Knowhere clusters, tags, summarizes, and indexes your save for semantic recall.
4. **Rediscover Naturally:** Get timely reminders, glance at your Android Home widget, or simply ask ChatGPT/Claude — Knowhere brings your own saves back to the surface.

---

<details>
<summary><h2>Self-Hosting &amp; Development</h2></summary>

### Project Structure
```text
Knowhere/
├── .github/workflows/     # CI/CD workflows (VPS deploy, Android build)
├── android/               # Native Android app (Kotlin, Jetpack Compose, WorkManager, FCM)
├── server/                # Express API, background jobs, MCP server & widget
├── shared/                # Shared TypeScript types & Zod schemas
└── web/                   # React 19 + Vite PWA frontend
```

### Prerequisites
- Node.js `>= 22`
- MongoDB Atlas (with `vector_index` on `resources.embedding` for semantic search)
- Firebase credentials (`server/firebase-service-account.json` & `android/app/google-services.json`, gitignored)
- Optional: `yt-dlp`, `OPENROUTER_KEY`, and `GROQ_API_KEY` for AI classification, embeddings, and video/Reel transcription
- Optional (Instagram DM Integration): Meta App & Instagram Professional account credentials (`INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET`, `INSTAGRAM_WEBHOOK_VERIFY_TOKEN`, `INSTAGRAM_ACCESS_TOKEN`, `INSTAGRAM_ACCOUNT_ID`, `INSTAGRAM_HANDLE`) with webhook callback URL `<your-server>/api/integrations/instagram/webhook` subscribed to `messages` (`instagram_business_basic` / `instagram_business_manage_messages` or `instagram_basic` / `instagram_manage_messages`)

### Quick Start
```bash
npm install
cp server/.env.example server/.env
npm run dev      # builds shared/ and starts server + web
npm run build    # production build (shared, server + mcp-widget, web)
npm run test     # runs test suites across workspaces
```

Android release APK:
```powershell
cd android
.\gradlew.bat assembleRelease
```

</details>
