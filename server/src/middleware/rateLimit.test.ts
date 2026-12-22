import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { rateLimit } from "./rateLimit.js";

describe("rateLimit middleware", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("allows requests within limit, blocks with 429 above limit, and resets after window", () => {
    const limiter = rateLimit("test-bucket", 2, 1000);
    const req: any = { ip: "1.2.3.4" };
    const status = vi.fn().mockReturnThis();
    const json = vi.fn();
    const res: any = { status, json };
    const next = vi.fn();

    limiter(req, res, next);
    limiter(req, res, next);
    expect(next).toHaveBeenCalledTimes(2);

    limiter(req, res, next);
    expect(status).toHaveBeenCalledWith(429);
    expect(json).toHaveBeenCalledWith({ error: "Too many attempts. Try again in a minute." });

    vi.advanceTimersByTime(1001);
    limiter(req, res, next);
    expect(next).toHaveBeenCalledTimes(3);
  });

  it("falls back to unknown IP and cleans up expired buckets on interval", () => {
    const limiter = rateLimit("cleanup-bucket", 1, 1000);
    const next = vi.fn();
    limiter({} as any, {} as any, next);
    expect(next).toHaveBeenCalledTimes(1);

    // Advance past 5-minute cleanup interval
    vi.advanceTimersByTime(5 * 60 * 1000 + 10);
    limiter({} as any, {} as any, next);
    expect(next).toHaveBeenCalledTimes(2);
  });
});
