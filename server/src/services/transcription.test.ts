import { describe, it, expect, vi, beforeEach } from "vitest";
import { isYouTubeUrl, isInstagramReelUrl, isTranscribableUrl, parseVttToText } from "./transcription.js";

describe("Transcription Service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
});
