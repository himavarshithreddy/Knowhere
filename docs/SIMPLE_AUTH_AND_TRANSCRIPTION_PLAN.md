# Knowhere — Simple Auth Options & Free Reel/YouTube Transcription Plan

---

## Part 1: 4 Simple Authentication Alternatives (No Complex OAuth/Firebase Required)

If you want to replace the current multi-provider setup (Firebase Google Sign-In + Coords + Email Recovery) with something much simpler:

| Option | How the User Logs In | Pros | Trade-offs | Best For |
|---|---|---|---|---|
| **1. Anonymous Device Workspace + 8-Char Sync Code** *(Recommended for simplicity)* | App opens **straight into Dashboard** (zero login screen!). Settings shows an 8-character Sync Code (`KW-7X9P-2M`) to link Web or another phone. | **Zero friction** — instant onboarding on Android & Web; works offline immediately. | Anyone with the 8-char code can access that space (add optional PIN lock). | Personal / casual second-brain users who hate login screens. |
| **2. Simple Username + 4–6 Digit PIN** | User picks a handle (`varshith`) + 4–6 digit PIN. Backend hashes PIN with `scrypt`/`bcrypt` and issues an HTTP-only JWT cookie. | Fast 3-second login on any device; no email verification, no Google Cloud SHA-1, no Firebase dependency. | No email recovery if PIN is forgotten (unless a recovery word/code is saved). | Very fast multi-user login without emails. |
| **3. Magic Passphrase (Single-Field Coords Only)** | Remove Google Sign-In and email binding; keep only a single memorable passphrase (e.g., 3–4 words) that deterministically maps to or unlocks a `uid`. | Minimal UI (1 input box, 1 button); zero password-reset infra. | Lower security if someone guesses a weak passphrase. | Ultra-minimalist single-input entry. |
| **4. Username + Password (Pure JWT, No Firebase)** | Standard `POST /api/auth/register` + `POST /api/auth/login` stored in MongoDB `User` (`passwordHash`), issuing a 30-day JWT cookie. | Familiar everywhere; completely removes `google-services.json`, SHA-1 headaches, and Firebase Admin SDK. | Requires a "Forgot Password" flow only if you want email resets later. | Traditional simple multi-user SaaS without Firebase. |

---

## Part 2: Free Transcription Pipeline for YouTube & Instagram Reels

Currently, `server/src/routes/metadata.ts` only scrapes HTML/OpenGraph metadata (`title`, `description`, thumbnail), which often misses what is actually **spoken** inside a YouTube video or Instagram Reel.

### Free Transcription Options (Ranked)

#### For YouTube Videos (100% Free, Fast, No GPU Needed)
1. **YouTube Captions / Timedtext Extraction (Best — Free & Instant):**
   - **Tools:** `youtube-transcript` (npm) or `yt-dlp --write-auto-subs --sub-lang en --skip-download`
   - **How it works:** Almost every YouTube video/Short has creator captions or YouTube's auto-generated captions already stored on YouTube's servers. Fetching them takes **~300–800ms**, costs **$0**, and uses virtually **zero CPU/RAM**.
   - **Fallback:** If a video has captions disabled, download audio (`yt-dlp -f bestaudio`) and run Speech-to-Text below.

#### For Instagram Reels & Audio Fallback (Free Options)
1. **Groq Whisper API (`whisper-large-v3-turbo`) — Free Tier (Recommended for Production Cloud Hosting):**
   - **Cost:** Free tier (generous daily/minute quota, ultra-fast ~1–2s per 60s Reel).
   - **How it works:** Download Reel audio stream (`yt-dlp -x --audio-format mp3` or `mp4` audio track up to 25 MB) → send to Groq's OpenAI-compatible `/audio/transcriptions` endpoint.
   - **Why it's ideal:** Uses **zero local RAM/CPU** on your Render/cloud server (critical on 512 MB–1 GB free/cheap containers).
2. **Hugging Face Inference API (`openai/whisper-large-v3` or `distil-whisper/distil-large-v3`) — Free Tier:**
   - **Cost:** Free rate-limited tier via `HF_TOKEN`.
   - **Trade-off:** Occasional cold-start delays (10–20s) on free tier.
3. **Self-Hosted Local Whisper (`whisper.cpp` / `faster-whisper` / `@xenova/transformers`) — 100% Free Forever:**
   - **Cost:** $0 API cost, runs locally inside your server/worker.
   - **Trade-off:** Needs ~500 MB–1.5 GB RAM (`tiny.en` / `base.en` model) and 5–15s CPU per Reel. Good on a VPS (2 GB+ RAM), too heavy for a 512 MB free dyno.

### Recommended Architecture in Knowhere (`server/`)
1. **Trigger:** Asynchronous background job right after `POST /api/resources` saves a YouTube or Instagram Reel link (never block the user's Save response).
2. **Pipeline (`server/src/services/transcribe.ts`):**
   - **Step 1 (YouTube):** Try fetching existing captions (`youtube-transcript` / `yt-dlp` subtitles). If found, skip audio download completely.
   - **Step 2 (Instagram Reel / Fallback):** Extract audio stream via `yt-dlp` (with size/duration cap, e.g. max 5 minutes / 20 MB) → transcribe via **Groq Whisper Free API** (`GROQ_API_KEY`) or local `whisper.cpp`.
   - **Step 3 (AI Enrichment):** Feed `transcript` (truncated to ~6,000 chars) + title into your LLM (`aiDescription` + `intentType`: `knowledge` vs `mission` + `tags`), store `transcript` on `Resource`, and re-run `generateResourceEmbedding(resource)` so **ChatGPT/Claude MCP `search` & `fetch` can recall exact spoken concepts from inside Reels & Videos!**
3. **Important Caveat for Instagram:**
   - Instagram frequently rate-limits or blocks unauthenticated cloud datacenter IPs (`429` / login wall) when `yt-dlp` tries to fetch Reel media. Using residential/session cookies (optional `IG_COOKIES` env) or handling failures gracefully (keeping OpenGraph metadata fallback) ensures saves never break.
