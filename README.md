<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="web/public/logo-square-transparent.svg">
    <img alt="Knowhere Logo" src="web/public/logo-square.svg" width="110" height="110">
  </picture>
  <h1>Knowhere</h1>
  <p><b>Your Private Second Brain &amp; Rediscovery Space</b></p>
  <p>Save links, notes, images, PDFs, YouTube videos, and Instagram Reels — accessible across Web, native Android, and ChatGPT/Claude via MCP.</p>
</div>

---

## Overview

**Knowhere** is a multi-user personal knowledge & rediscovery platform designed to help you capture anything worth remembering and surface it right when you need it.

- **Web PWA (`web/`):** React 19 + Vite + TypeScript workspace with Dashboard, Missions, Library, Favorites, Archive, Trash, Vault PIN lock, and Web Push.
- **Native Android App (`android/`):** Kotlin + Jetpack Compose app featuring a 75% translucent Share Sheet overlay (`ACTION_SEND`), Direct Share shortcuts, Biometric + PIN Vault lock, Home Screen Widget, Offline SQLite + WorkManager sync, local reminders, and Google FCM push notifications.
- **Backend & MCP Server (`server/`):** Express + MongoDB + Firebase Auth/Storage + OpenRouter/Gemini AI classification + `yt-dlp` & Groq Whisper transcription + OAuth 2.1 / Streamable HTTP MCP server (`/mcp`) with hybrid Atlas `$vectorSearch` + keyword recall.
- **Shared Contracts (`shared/`):** Shared TypeScript types and Zod schemas used across Web and Server.

---

## Project Structure

```text
Knowhere/
├── .github/workflows/     # CI/CD workflows (VPS deploy, Android build)
├── android/               # Native Android application (Kotlin + Jetpack Compose)
│   └── app/src/main/      # Activities, Compose screens, offline DB, widget, FCM
├── server/                # Express API, background jobs, and MCP server
│   ├── mcp-widget/        # Interactive MCP App widget UI for ChatGPT/Claude
│   └── src/
│       ├── jobs/          # Trash purge, aging, and transcription retry crons
│       ├── mcp/           # MCP Streamable HTTP/SSE transport, tools, prompts, widget
│       ├── middleware/    # Session auth & OAuth 2.1 bearer context
│       ├── models/        # Mongoose schemas (User, Category, Resource, OAuth)
│       ├── routes/        # REST API & OAuth 2.1 endpoints
│       └── services/      # Embeddings, hybrid search, AI classifier, transcription, push
├── shared/                # Shared TypeScript types & Zod validation schemas
├── web/                   # React 19 + Vite PWA frontend
│   ├── public/            # Icons, manifest, robots/sitemap
│   └── src/               # Pages, components, contexts, service worker
├── package.json           # Root npm workspaces configuration
└── tsconfig.json          # Base TypeScript configuration
```

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Web** | React 19, TypeScript, Vite 8, React Router, Framer Motion, Web Push |
| **Android** | Kotlin, Jetpack Compose, Material 3, Credentials / Google Sign-In, BiometricPrompt, WorkManager, SQLite, FCM |
| **Backend** | Node.js 22+, Express 4, MongoDB / Mongoose, Atlas Vector Search, `node-cron`, Cheerio, Playwright |
| **AI & Media** | OpenRouter (Gemini classification & `google/gemini-embedding-001`), `yt-dlp`, Groq Whisper (`whisper-large-v3`) |
| **MCP** | `@modelcontextprotocol/sdk` (Streamable HTTP + SSE), OAuth 2.1 + PKCE + Dynamic Client Registration |

---

## Local Development

### Prerequisites
- Node.js `>= 22`
- MongoDB Atlas (or local MongoDB)
- Firebase project credentials (`server/firebase-service-account.json` & `android/app/google-services.json`, both gitignored)
- Optional: `yt-dlp` and `GROQ_API_KEY` for YouTube/Instagram Reel transcription

### Install & Run
```bash
npm install
cp server/.env.example server/.env   # configure MONGODB_URI, JWT_SECRET, Firebase, OpenRouter, Groq
npm run dev                          # builds shared/ and runs server + web concurrently
```

### Build & Test
```bash
npm run build        # builds shared, server (+ mcp-widget), and web
npm run test         # runs shared, server (Vitest), and web test suites
```

For Android:
```powershell
cd android
.\gradlew.bat assembleRelease
```
