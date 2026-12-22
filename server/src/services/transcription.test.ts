import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";

const { execFileMock, resFindByIdMock, resUpdateOneMock, classifyMock, embedMock, whisperCreateMock } = vi.hoisted(() => ({
  execFileMock: vi.fn(),
  resFindByIdMock: vi.fn(),
  resUpdateOneMock: vi.fn(),
  classifyMock: vi.fn(),
  embedMock: vi.fn(),
  whisperCreateMock: vi.fn(),
}));

vi.mock("node:child_process", () => ({
  execFile: (cmd: string, args: string[], opts: any, cb?: any) => {
    const callback = typeof opts === "function" ? opts : cb;
    Promise.resolve(execFileMock(cmd, args, opts))
      .then((res) => callback(null, res))
      .catch((err) => callback(err));
  },
}));
vi.mock("../config.js", () => ({
  config: {
    ytDlpPath: "yt-dlp",
    groqApiKey: "groq-test-key",
    ytCookiesPath: "",
    igCookiesPath: "",
  },
}));
vi.mock("../models/index.js", () => ({
  Resource: { findById: resFindByIdMock, updateOne: resUpdateOneMock },
}));
vi.mock("./classifier.js", () => ({ classifyResource: classifyMock }));
vi.mock("./embedding.js", () => ({ generateResourceEmbedding: embedMock }));
vi.mock("openai", () => ({
  default: class {
    audio = { transcriptions: { create: whisperCreateMock } };
  },
}));

import {
  isYouTubeUrl,
  isInstagramReelUrl,
  isTranscribableUrl,
  parseVttToText,
  extractTranscriptForUrl,
  transcribeAndEnrichResource,
  MAX_TRANSCRIPTION_ATTEMPTS,
} from "./transcription.js";

describe("Transcription Service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resUpdateOneMock.mockResolvedValue({});
  });

  it("detects YouTube watch, shorts, and youtu.be URLs", () => {
    expect(isYouTubeUrl("https://www.youtube.com/watch?v=0bHoB32fuj0")).toBe(true);
    expect(isYouTubeUrl("https://youtu.be/0bHoB32fuj0")).toBe(true);
    expect(isYouTubeUrl("https://youtube.com/shorts/abc123")).toBe(true);
    expect(isYouTubeUrl("https://example.com/article")).toBe(false);
  });

  it("detects Instagram Reel and post URLs", () => {
    expect(isInstagramReelUrl("https://www.instagram.com/reel/DG12345/")).toBe(true);
    expect(isInstagramReelUrl("https://instagram.com/reels/XYZ987/")).toBe(true);
    expect(isInstagramReelUrl("https://www.instagram.com/p/ABC123/")).toBe(true);
    expect(isTranscribableUrl("https://www.instagram.com/reel/DG12345/")).toBe(true);
    expect(isInstagramReelUrl("https://github.com/modelcontextprotocol")).toBe(false);
  });

  it("parses WebVTT subtitles into clean deduplicated text", () => {
    const vtt = `WEBVTT
Kind: captions
Language: en

00:00:00.000 --> 00:00:02.000
<c>Welcome to dynamic</c> programming

00:00:02.000 --> 00:00:04.000
Welcome to dynamic programming

00:00:04.000 --> 00:00:06.000
Today we cover memoization &nbsp;and&amp; tabulation.`;

    const parsed = parseVttToText(vtt);
    expect(parsed).toBe("Welcome to dynamic programming Today we cover memoization and& tabulation.");
  });

  it("extractTranscriptForUrl reads YouTube VTT captions without invoking Groq Whisper", async () => {
    execFileMock.mockImplementationOnce(async (_cmd: string, args: string[]) => {
      const outIdx = args.indexOf("-o");
      const outPrefix = args[outIdx + 1];
      fs.writeFileSync(`${outPrefix}.en.vtt`, "WEBVTT\n\n00:00:00.000 --> 00:00:02.000\nDistributed caching using consistent hashing rings.");
      return { stdout: "", stderr: "" };
    });

    const text = await extractTranscriptForUrl("https://www.youtube.com/watch?v=abc");
    expect(text).toBe("Distributed caching using consistent hashing rings.");
    expect(whisperCreateMock).not.toHaveBeenCalled();
  });

  it("extractTranscriptForUrl downloads Instagram audio and transcribes via Groq Whisper", async () => {
    execFileMock.mockImplementationOnce(async (_cmd: string, args: string[]) => {
      const outIdx = args.indexOf("-o");
      const tmpDir = path.dirname(args[outIdx + 1]);
      fs.writeFileSync(path.join(tmpDir, "audio.m4a"), Buffer.from("fake-m4a"));
      return { stdout: "", stderr: "" };
    });
    const readStreamSpy = vi.spyOn(fs, "createReadStream").mockReturnValueOnce("mock-stream" as any);
    whisperCreateMock.mockResolvedValueOnce("Learn Redis pubsub in 30 seconds.");

    const text = await extractTranscriptForUrl("https://www.instagram.com/reel/XYZ/");
    readStreamSpy.mockRestore();
    expect(text).toBe("Learn Redis pubsub in 30 seconds.");
    expect(whisperCreateMock).toHaveBeenCalledTimes(1);
  });

  it("transcribeAndEnrichResource updates classification/embedding on success and schedules backoff on failure", async () => {
    resFindByIdMock.mockResolvedValueOnce(null);
    await transcribeAndEnrichResource("missing");
    expect(resUpdateOneMock).not.toHaveBeenCalled();

    const doc = {
      _id: "res-1",
      url: "https://www.youtube.com/watch?v=ok",
      title: "Caching",
      description: "",
      intentType: "unclassified",
      tags: [],
      transcriptionStatus: "pending",
      transcriptionAttempts: 0,
    };
    resFindByIdMock.mockResolvedValueOnce(doc).mockResolvedValueOnce(doc);
    execFileMock.mockImplementationOnce(async (_cmd: string, args: string[]) => {
      const outIdx = args.indexOf("-o");
      fs.writeFileSync(`${args[outIdx + 1]}.en.vtt`, "WEBVTT\n\n00:00:00.000 --> 00:00:02.000\nThis video explains Redis consistent hashing in depth.");
      return { stdout: "", stderr: "" };
    });
    classifyMock.mockResolvedValueOnce({
      intentType: "knowledge",
      tags: ["redis", "caching"],
      aiDescription: "Explains Redis consistent hashing.",
    });
    embedMock.mockResolvedValueOnce([0.2, 0.4]);

    await transcribeAndEnrichResource("res-1");
    expect(resUpdateOneMock).toHaveBeenCalledWith(
      { _id: "res-1" },
      expect.objectContaining({
        $set: expect.objectContaining({
          transcriptionStatus: "completed",
          aiDescription: "Explains Redis consistent hashing.",
          intentType: "knowledge",
        }),
      })
    );

    resFindByIdMock.mockResolvedValueOnce({
      _id: "res-2",
      url: "https://www.instagram.com/reel/FAIL/",
      transcriptionStatus: "pending",
      transcriptionAttempts: MAX_TRANSCRIPTION_ATTEMPTS - 1,
    });
    execFileMock.mockRejectedValueOnce(new Error("HTTP 429 rate limited"));
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    await transcribeAndEnrichResource("res-2");
    warnSpy.mockRestore();

    expect(resUpdateOneMock).toHaveBeenLastCalledWith(
      { _id: "res-2" },
      expect.objectContaining({
        $set: expect.objectContaining({
          transcriptionStatus: "failed",
          transcriptionAttempts: MAX_TRANSCRIPTION_ATTEMPTS,
          transcriptionNextRetryAt: null,
        }),
      })
    );
  });
});
