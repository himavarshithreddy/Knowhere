import { describe, it, expect, vi, beforeEach } from "vitest";

const { lookupMock } = vi.hoisted(() => ({
  lookupMock: vi.fn(),
}));

vi.mock("node:dns/promises", () => ({
  default: {
    lookup: lookupMock,
  },
}));

import { isPrivateIp, assertSafePublicUrl, safeFetch } from "./security.js";

describe("security utils", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  describe("isPrivateIp", () => {
    it("identifies invalid, loopback, link-local, ULA, and RFC1918 IPs as private", () => {
      expect(isPrivateIp("not-an-ip")).toBe(true);
      expect(isPrivateIp("::1")).toBe(true);
      expect(isPrivateIp("fc00::1")).toBe(true);
      expect(isPrivateIp("fd12:3456::1")).toBe(true);
      expect(isPrivateIp("fe80::1")).toBe(true);
      expect(isPrivateIp("10.0.0.1")).toBe(true);
      expect(isPrivateIp("127.0.0.1")).toBe(true);
      expect(isPrivateIp("0.0.0.0")).toBe(true);
      expect(isPrivateIp("169.254.169.254")).toBe(true);
      expect(isPrivateIp("172.16.0.1")).toBe(true);
      expect(isPrivateIp("172.31.255.255")).toBe(true);
      expect(isPrivateIp("192.168.1.1")).toBe(true);
    });

    it("allows public IPv4 and IPv6 addresses", () => {
      expect(isPrivateIp("8.8.8.8")).toBe(false);
      expect(isPrivateIp("172.32.0.1")).toBe(false);
      expect(isPrivateIp("2001:4860:4860::8888")).toBe(false);
    });
  });

  describe("assertSafePublicUrl", () => {
    it("rejects non-HTTP(S) protocols and blocked hostnames", async () => {
      await expect(assertSafePublicUrl("ftp://example.com/a")).rejects.toThrow("Only HTTP(S) URLs are supported.");
      await expect(assertSafePublicUrl("http://localhost:3000")).rejects.toThrow("This host is not allowed.");
      await expect(assertSafePublicUrl("http://metadata.google.internal/computeMetadata")).rejects.toThrow("This host is not allowed.");
    });

    it("rejects DNS resolving to private or empty addresses", async () => {
      lookupMock.mockResolvedValueOnce([{ address: "127.0.0.1", family: 4 }]);
      await expect(assertSafePublicUrl("https://evil.example.com")).rejects.toThrow("Private network URLs are not allowed.");

      lookupMock.mockResolvedValueOnce([]);
      await expect(assertSafePublicUrl("https://empty.example.com")).rejects.toThrow("Private network URLs are not allowed.");
    });

    it("returns parsed URL for public DNS results", async () => {
      lookupMock.mockResolvedValueOnce([{ address: "93.184.216.34", family: 4 }]);
      const url = await assertSafePublicUrl("https://example.com/path");
      expect(url.hostname).toBe("example.com");
    });
  });

  describe("safeFetch", () => {
    it("returns direct non-redirect response", async () => {
      lookupMock.mockResolvedValue([{ address: "93.184.216.34", family: 4 }]);
      const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response("ok", { status: 200 })
      );

      const res = await safeFetch("https://example.com", new AbortController().signal);
      expect(res.status).toBe(200);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    it("follows safe redirects and rejects missing location or >4 redirects", async () => {
      lookupMock.mockResolvedValue([{ address: "93.184.216.34", family: 4 }]);
      vi.spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: "/next" } }))
        .mockResolvedValueOnce(new Response("final", { status: 200 }));

      const okRes = await safeFetch("https://example.com/start", new AbortController().signal);
      expect(okRes.status).toBe(200);

      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(null, { status: 301 }));
      await expect(safeFetch("https://example.com/noloc", new AbortController().signal)).rejects.toThrow("Invalid redirect.");

      vi.spyOn(globalThis, "fetch").mockResolvedValue(
        new Response(null, { status: 302, headers: { location: "/loop" } })
      );
      await expect(safeFetch("https://example.com/loop", new AbortController().signal)).rejects.toThrow("Too many redirects.");
    });
  });
});
