import { describe, it, expect, vi, beforeEach } from "vitest";

const { findOneMock, findOneAndUpdateMock, updateOneMock } = vi.hoisted(() => ({
  findOneMock: vi.fn(),
  findOneAndUpdateMock: vi.fn(),
  updateOneMock: vi.fn(),
}));

vi.mock("../models/Instagram.js", () => ({
  InstagramAppCredential: {
    findOne: findOneMock,
    findOneAndUpdate: findOneAndUpdateMock,
    updateOne: updateOneMock,
  },
}));

vi.mock("../config.js", () => ({
  config: {
    jwtSecret: "test-jwt-secret-1234",
    instagramTokenEncryptionKey: "test-ig-encryption-key-5678",
    instagramAppSecret: "app-secret-xyz",
    instagramWebhookVerifyToken: "verify-token-abc",
    instagramAccessToken: "env-access-token",
    instagramAccountId: "ig-acct-1",
    instagramGraphBaseUrl: "https://graph.instagram.com",
    instagramGraphVersion: "v21.0",
  },
}));

import {
  decryptSecret,
  encryptSecret,
  exchangeShortLivedInstagramToken,
  getActiveInstagramAccessToken,
  getInstagramTokenHealth,
  refreshInstagramAccessToken,
} from "./instagramToken.js";

describe("instagramToken service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it("encrypts and decrypts secrets symmetrically using AES-256-GCM", () => {
    const encrypted = encryptSecret("IGQV-super-secret-token");
    expect(encrypted).not.toContain("IGQV-super-secret-token");
    expect(encrypted.split(".")).toHaveLength(3);
    expect(decryptSecret(encrypted)).toBe("IGQV-super-secret-token");
  });

  it("returns decrypted active token from DB and handles expired/invalid states", async () => {
    const encrypted = encryptSecret("db-token-1");
    findOneMock.mockResolvedValueOnce({
      encryptedAccessToken: encrypted,
      status: "active",
      expiresAt: new Date(Date.now() + 30 * 86_400_000),
    });
    expect(await getActiveInstagramAccessToken()).toBe("db-token-1");

    findOneMock.mockResolvedValueOnce({
      encryptedAccessToken: encrypted,
      status: "active",
      expiresAt: new Date(Date.now() - 1000),
    });
    updateOneMock.mockResolvedValueOnce({});
    expect(await getActiveInstagramAccessToken()).toBeNull();
    expect(updateOneMock).toHaveBeenCalledWith(
      { key: "official" },
      expect.objectContaining({ $set: expect.objectContaining({ status: "expired" }) })
    );

    findOneMock.mockResolvedValueOnce({
      encryptedAccessToken: encrypted,
      status: "invalid",
    });
    expect(await getActiveInstagramAccessToken()).toBeNull();
  });

  it("exchanges short-lived tokens and refreshes expiring long-lived tokens", async () => {
    findOneAndUpdateMock.mockResolvedValue({});
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ access_token: "long-token-123", expires_in: 5184000 }),
    }));

    const exchanged = await exchangeShortLivedInstagramToken("short-token");
    expect(exchanged.expiresAt).toBeTruthy();
    expect(findOneAndUpdateMock).toHaveBeenCalledWith(
      { key: "official" },
      expect.objectContaining({
        $set: expect.objectContaining({ status: "active" }),
      }),
      expect.anything()
    );

    const encryptedOld = encryptSecret("old-long-token");
    findOneMock.mockResolvedValueOnce({
      encryptedAccessToken: encryptedOld,
      accountId: "ig-acct-1",
      tokenType: "instagram_user",
      lastRefreshedAt: new Date(Date.now() - 48 * 60 * 60 * 1000),
      expiresAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ access_token: "refreshed-token-456", expires_in: 5184000 }),
    }));

    const refreshed = await refreshInstagramAccessToken(false);
    expect(refreshed.refreshed).toBe(true);
  });

  it("marks token invalid when Meta returns OAuth error 190 and never leaks token in health", async () => {
    const encryptedOld = encryptSecret("bad-token");
    findOneMock.mockResolvedValueOnce({
      encryptedAccessToken: encryptedOld,
      lastRefreshedAt: new Date(Date.now() - 48 * 60 * 60 * 1000),
      expiresAt: new Date(Date.now() + 2 * 86_400_000),
    });
    updateOneMock.mockResolvedValueOnce({});
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 400,
      json: async () => ({ error: { message: "Invalid OAuth access token", code: 190 } }),
    }));

    const res = await refreshInstagramAccessToken(false);
    expect(res.refreshed).toBe(false);
    expect(updateOneMock).toHaveBeenCalledWith(
      { key: "official" },
      expect.objectContaining({ $set: expect.objectContaining({ status: "invalid" }) })
    );

    findOneMock.mockResolvedValueOnce({
      encryptedAccessToken: encryptedOld,
      status: "active",
      expiresAt: new Date(Date.now() + 3 * 86_400_000),
      lastRefreshedAt: new Date(),
    });
    const health = await getInstagramTokenHealth();
    expect(health.configured).toBe(true);
    expect(health.tokenStatus).toBe("expiring_soon");
    expect(JSON.stringify(health)).not.toContain("bad-token");
  });
});
