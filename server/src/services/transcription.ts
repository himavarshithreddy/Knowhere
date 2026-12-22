import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import OpenAI from "openai";
import PQueue from "p-queue";
import { config } from "../config.js";
import { Resource } from "../models/index.js";
import { classifyResource } from "./classifier.js";
import { generateResourceEmbedding } from "./embedding.js";

const execFileAsync = promisify(execFile);

// Gentle queue: max 1 job at a time, spaced at least 8s apart so we never burst YouTube, Instagram, or Groq
const transcriptionQueue = new PQueue({
  concurrency: 1,
  intervalCap: 1,
  interval: 8000,
});

const BACKOFF_MS = [
  15 * 60 * 1000,       // Attempt 1 -> 15 minutes
  60 * 60 * 1000,       // Attempt 2 -> 1 hour
  4 * 60 * 60 * 1000,   // Attempt 3 -> 4 hours
  12 * 60 * 60 * 1000,  // Attempt 4 -> 12 hours
  24 * 60 * 60 * 1000,  // Attempt 5 -> 24 hours
];

export const MAX_TRANSCRIPTION_ATTEMPTS = 5;

const REALISTIC_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export function isYouTubeUrl(rawUrl?: string | null): boolean {
  if (!rawUrl) return false;
  return /^https?:\/\/(www\.|m\.)?(youtube\.com\/(watch|shorts)|youtu\.be\/)/i.test(rawUrl.trim());
}

export function isInstagramReelUrl(rawUrl?: string | null): boolean {
  if (!rawUrl) return false;
  return /^https?:\/\/(www\.)?instagram\.com\/(reel|reels|p)\//i.test(rawUrl.trim());
}

export function isTranscribableUrl(rawUrl?: string | null): boolean {
  return isYouTubeUrl(rawUrl) || isInstagramReelUrl(rawUrl);
}

/**
 * Parses WebVTT subtitles into clean deduplicated plain text.
 */
export function parseVttToText(vtt: string): string {
  const lines = vtt.split(/\r?\n/);
  const cleaned: string[] = [];
  let prev = "";

  for (const rawLine of lines) {
    const line = rawLine
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/\s+/g, " ")
      .trim();

    if (
      !line ||
      line === "WEBVTT" ||
      line.startsWith("Kind:") ||
      line.startsWith("Language:") ||
      line.includes("-->") ||
      /^\d+$/.test(line)
    ) {
      continue;
    }

    if (line !== prev) {
      cleaned.push(line);
      prev = line;
    }
  }

  return cleaned.join(" ").trim();
}

function buildYtDlpBaseArgs(url: string): string[] {
  const args = [
    "--no-playlist",
    "--no-warnings",
    "--sleep-requests", "2",
    "--retries", "1",
    "--user-agent", REALISTIC_UA,
  ];
  if (isYouTubeUrl(url)) {
    args.push("--js-runtimes", "node", "--remote-components", "ejs:github");
    if (config.ytCookiesPath && fs.existsSync(config.ytCookiesPath)) {
      args.push("--cookies", config.ytCookiesPath);
    } else {
      args.push("--extractor-args", "youtube:player_client=android,ios,web");
    }
  }
  if (isInstagramReelUrl(url) && config.igCookiesPath && fs.existsSync(config.igCookiesPath)) {
    args.push("--cookies", config.igCookiesPath);
  }
  return args;
}

async function fetchYouTubeTranscriptViaYtDlp(url: string, tmpDir: string): Promise<string | null> {
  const outTemplate = path.join(tmpDir, "yt_sub");
  const args = [
    ...buildYtDlpBaseArgs(url),
    "--write-auto-subs",
    "--write-subs",
    "--sub-lang", "en,en-US,en-GB",
    "--sub-format", "vtt",
    "--skip-download",
    "-o", outTemplate,
    url,
  ];

  await execFileAsync(config.ytDlpPath, args, { timeout: 45_000 });

  const files = fs.readdirSync(tmpDir).filter((f) => f.endsWith(".vtt"));
  if (files.length === 0) return null;

  const vttContent = fs.readFileSync(path.join(tmpDir, files[0]), "utf-8");
  const text = parseVttToText(vttContent);
  return text.length >= 20 ? text : null;
}

async function downloadAudioViaYtDlp(url: string, tmpDir: string): Promise<string> {
  const outTemplate = path.join(tmpDir, "audio.%(ext)s");
  const args = [
    ...buildYtDlpBaseArgs(url),
    "-f", "bestaudio[ext=m4a]/bestaudio[filesize<24M]/best[ext=mp4][filesize<24M]/best[filesize<24M]",
    "--max-filesize", "24M",
    "-o", outTemplate,
    url,
  ];

  await execFileAsync(config.ytDlpPath, args, { timeout: 90_000 });

  const audioFile = fs.readdirSync(tmpDir).find((f) => f.startsWith("audio."));
  if (!audioFile) {
    throw new Error("yt-dlp did not produce an audio file.");
  }
  return path.join(tmpDir, audioFile);
}

async function transcribeWithGroqWhisper(audioFilePath: string): Promise<string> {
  if (!config.groqApiKey) {
    throw new Error("GROQ_API_KEY is not configured.");
  }

  const groq = new OpenAI({
    baseURL: "https://api.groq.com/openai/v1",
    apiKey: config.groqApiKey,
  });

  const resp = await groq.audio.transcriptions.create({
    file: fs.createReadStream(audioFilePath),
    model: config.whisperModel,
    response_format: "text",
  });

  const text = typeof resp === "string" ? resp : (resp as any).text || "";
  return text.trim();
}

export async function extractTranscriptForUrl(url: string): Promise<string> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "knowhere-tr-"));
  try {
    if (isYouTubeUrl(url)) {
      const ytCaptions = await fetchYouTubeTranscriptViaYtDlp(url, tmpDir).catch(() => null);
      if (ytCaptions) return ytCaptions;
    }

    const audioPath = await downloadAudioViaYtDlp(url, tmpDir);
    const transcript = await transcribeWithGroqWhisper(audioPath);
    if (!transcript) {
      throw new Error("Empty transcript returned.");
    }
    return transcript;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

export function enqueueResourceTranscription(resourceId: string): void {
  transcriptionQueue.add(async () => {
    await transcribeAndEnrichResource(resourceId);
  }).catch((err) => {
    console.error(`[Transcription] Queue error for ${resourceId}:`, err);
  });
}

export async function transcribeAndEnrichResource(resourceId: string): Promise<void> {
  const resource = await Resource.findById(resourceId);
  if (!resource || resource.deletedAt || !resource.url || !isTranscribableUrl(resource.url)) {
    return;
  }
  if (resource.transcriptionStatus === "completed") {
    return;
  }

  await Resource.updateOne(
    { _id: resource._id },
    { $set: { transcriptionStatus: "processing" } }
  );

  try {
    const transcript = await extractTranscriptForUrl(resource.url);
    const classification = await classifyResource(
      resource.title || "",
      resource.description || "",
      resource.url,
      resource.metadata as any,
      transcript
    );

    const updatePayload: any = {
      transcriptionStatus: "completed",
      transcriptionError: null,
      transcriptionNextRetryAt: null,
      tags: classification.tags?.length ? classification.tags : resource.tags,
    };

    if (classification.aiDescription) {
      updatePayload.aiDescription = classification.aiDescription;
    }
    if ((!resource.intentType || resource.intentType === "unclassified") && classification.intentType) {
      updatePayload.intentType = classification.intentType;
    }

    await Resource.updateOne({ _id: resource._id }, { $set: updatePayload });

    const refreshed = await Resource.findById(resource._id);
    if (refreshed) {
      const embedding = await generateResourceEmbedding(refreshed);
      if (embedding) {
        await Resource.updateOne({ _id: resource._id }, { $set: { embedding } });
      }
    }
  } catch (err: any) {
    const attempts = (resource.transcriptionAttempts ?? 0) + 1;
    const isExhausted = attempts >= MAX_TRANSCRIPTION_ATTEMPTS;
    const backoff = BACKOFF_MS[Math.min(attempts - 1, BACKOFF_MS.length - 1)];
    const nextRetry = isExhausted ? null : new Date(Date.now() + backoff);

    await Resource.updateOne(
      { _id: resource._id },
      {
        $set: {
          transcriptionStatus: isExhausted ? "failed" : "pending",
          transcriptionAttempts: attempts,
          transcriptionNextRetryAt: nextRetry,
          transcriptionError: String(err?.message || err).slice(0, 500),
        },
      }
    );
    console.warn(
      `[Transcription] Attempt ${attempts}/${MAX_TRANSCRIPTION_ATTEMPTS} failed for ${resourceId}: ${err?.message || err}`
    );
  }
}
