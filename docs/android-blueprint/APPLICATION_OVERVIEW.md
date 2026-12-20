# Application Overview

## 1. Purpose & Product Summary

**Knowhere** is a personal knowledge, resource, and mission-tracking system. It enables users to capture links, notes, images, and PDFs, organize them into user-defined clusters (categories) and tags, classify items as **Knowledge** or actionable **Missions** (with milestones, target dates, and reminders), lock sensitive items behind a 4-digit **Vault PIN**, and surface forgotten items through **Rediscovery**, analytics, and scheduled push notifications.

The existing product is a TypeScript monorepo (`knowhere`) with three npm workspaces:
- `shared/`: Shared Zod schemas, TypeScript types, upload constraints, and Coordinates (`AA-0000`) utilities.
- `server/`: Node.js + Express 4 REST API, MongoDB/Mongoose persistence, Firebase Admin & Storage integration, AI classification/embeddings/intelligence (via OpenRouter), metadata extraction (Cheerio + Playwright), Web Push + cron jobs, and an MCP server (`mcp-server.ts`).
- `web/`: React 19 + Vite 8 PWA with Three.js cosmic landing visuals, Framer Motion animations, and Workbox service worker (`sw.ts`).

---

## 2. High-Level Architecture

```mermaid
flowchart LR
    Web["Web PWA (React 19 + Vite 8)"] -->|HTTPS + Cookie Auth| API["Express 4 Server (/api/*)"]
    Android["Future Native Android (Kotlin + Compose)"] -->|HTTPS + Cookie/Token Auth| API
    Web -->|Google Sign-In / Email Link| FBAuth["Firebase Auth"]
    API -->|Verify ID Tokens| FBAdmin["Firebase Admin SDK"]
    API -->|Upload / Stream Files| FBStore["Firebase Storage"]
    API -->|Persist Docs & Vector Search| Mongo["MongoDB + Mongoose"]
    API -->|Classify, Embed, Recap| OpenRouter["OpenRouter (Gemini 2.5 Flash / Embeddings)"]
    API -->|Scrape Fallback| Playwright["Playwright Chromium"]
    API -->|Web Push| Push["VAPID Web Push"]
```

---

## 3. Existing Technology Stack

| Layer | Technologies & Libraries |
| :--- | :--- |
| **Monorepo** | npm workspaces (`shared`, `server`, `web`), TypeScript `^5.7.3`, `concurrently` |
| **Frontend (`web/`)** | React 19, Vite 8, `vite-plugin-pwa` (Workbox `injectManifest`), React Router DOM v7, Framer Motion 12, Three.js, Lucide React, React Hook Form, Zod, Firebase Web SDK 12 |
| **Backend (`server/`)** | Node.js ≥22, Express 4, Mongoose 8 (MongoDB), Firebase Admin 14, `jsonwebtoken`, `jose`, `bcryptjs`, `multer` (memory storage), `cheerio`, `playwright`, `openai` (OpenRouter), `p-queue`, `lru-cache`, `web-push`, `node-cron`, `@modelcontextprotocol/sdk` |
| **Shared (`shared/`)** | `zod`, Web Crypto (`globalThis.crypto.getRandomValues`) |

---

## 4. Core Feature Pillars

1. **Dual Authentication & Recovery:**
   - **Google Sign-In:** Firebase Auth popup → Firebase ID token → server `/api/auth/session` → HTTP-only 30-day JWT cookie (`token`).
   - **Coordinates (`AA-0000`):** Frictionless code-based login/registration with server-generated available suggestions, optional recovery email via Firebase email-link sign-in, and `/recover` flow.
2. **Unified Resource Capture:**
   - Four resource types: `link`, `note`, `image`, `pdf`.
   - Automatic URL metadata extraction (oEmbed fast-paths for X/Twitter, YouTube, Instagram; Cheerio HTML scrape; Playwright Chromium fallback; SSRF-protected).
   - File uploads up to 25 MB (`image/jpeg`, `image/png`, `image/webp`, `image/gif`, `application/pdf`) streamed to/from Firebase Storage.
   - Asynchronous AI classification (`intentType`, `tags`, `aiDescription`) and vector embedding generation.
3. **Library, Clusters & Search:**
   - Browse by **Clusters** (user-defined categories, reorderable, default `"General"`) or **All discoveries**.
   - Views: `grid`, `list`, `detail` (saved to user preferences), plus `comfortable` / `compact` density.
   - Multi-field search, tag multi-select filtering, intent filtering, sorting (`newest`, `oldest`, `az`), and infinite scroll (50 items per page).
   - Dedicated folders: **Favorites** (`/favorites`), **Archive** (`/archive`), and **Trash** (`/trash`, 30-day soft-delete).
4. **Missions & Action Tracking:**
   - Missions (`intentType === "mission"`) track `actionStatus` (`saved`, `reviewed`, `in_progress`, `applied`, `completed`, `dormant`, `archived`), `targetDate`, `remindAt`, and interactive `milestones` checklists.
   - Automatic 90-day aging job transitions stale missions to `dormant`.
5. **Dashboard, Rediscovery & Analytics:**
   - AI-generated `IntelligencePanel` (summary, key metrics, trends, anomalies, forecasts, actionable advice).
   - **Transmissions** (tiered rediscovery recommendations), **Interest Map** (top 15 tag clusters), **Active Missions**, **Broken Promises** (dormant items), and **Opportunities**.
6. **Vault (PIN Protection):**
   - 4-digit PIN locks sensitive resources (`locked: true`), blurring card previews and gating detail access behind PIN verification.
7. **Notifications & Export:**
   - Scheduled cron reminders (`remindAt`) and daily rediscovery pushes (11:00 & 19:00) with HMAC-signed click tracking (`/api/push/ack`).
   - Full library export in **JSON** or **CSV**.

---

## 5. Key Architectural Notes for Native Android

- **Backend Reuse:** The native Android app will communicate directly with the existing hosted Express API (`/api/*`). No backend rewrite is required.
- **Session Cookie vs. Bearer Token:** The web client relies on `credentials: "include"` with an `httpOnly` cookie (`token`). Native Android networking (OkHttp/Ktor) must persist and send this cookie (via `CookieJar`) or the server's `requireAuth` middleware would need to accept a Bearer header if token-based auth is preferred.
- **Visual Identity:** Knowhere has a distinct cosmic/space-observatory aesthetic (`Nippo` + `IBM Plex Mono`, deep slate `#10141d` + amber gold `#d89b4a` in dark mode; warm parchment `#e8dfc8` + deep steel blue `#2e4f6d` in light mode) that should be translated to Material 3 + Jetpack Compose.
