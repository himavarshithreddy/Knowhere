import { describe, it, expect, vi, beforeEach } from "vitest";

const {
  linkFindOneMock,
  linkCreateMock,
  linkDeleteOneMock,
  linkDeleteManyMock,
  codeFindOneMock,
  codeFindOneAndUpdateMock,
  codeCreateMock,
  codeUpdateManyMock,
  codeDeleteManyMock,
  attemptFindOneMock,
  attemptFindOneAndUpdateMock,
  attemptDeleteOneMock,
  fetchProfileMock,
  getTokenHealthMock,
} = vi.hoisted(() => ({
  linkFindOneMock: vi.fn(),
  linkCreateMock: vi.fn(),
  linkDeleteOneMock: vi.fn(),
  linkDeleteManyMock: vi.fn(),
  codeFindOneMock: vi.fn(),
  codeFindOneAndUpdateMock: vi.fn(),
  codeCreateMock: vi.fn(),
  codeUpdateManyMock: vi.fn(),
  codeDeleteManyMock: vi.fn(),
  attemptFindOneMock: vi.fn(),
  attemptFindOneAndUpdateMock: vi.fn(),
  attemptDeleteOneMock: vi.fn(),
  fetchProfileMock: vi.fn(),
  getTokenHealthMock: vi.fn(),
}));

vi.mock("../models/Instagram.js", () => ({
  InstagramAccountLink: {
    findOne: linkFindOneMock,
    create: linkCreateMock,
    deleteOne: linkDeleteOneMock,
    deleteMany: linkDeleteManyMock,
  },
  InstagramPairingCode: {
    findOne: codeFindOneMock,
    findOneAndUpdate: codeFindOneAndUpdateMock,
    create: codeCreateMock,
    updateMany: codeUpdateManyMock,
    deleteMany: codeDeleteManyMock,
  },
  InstagramPairingAttempt: {
    findOne: attemptFindOneMock,
    findOneAndUpdate: attemptFindOneAndUpdateMock,
    deleteOne: attemptDeleteOneMock,
  },
}));

vi.mock("./instagramClient.js", () => ({
  fetchInstagramUserProfile: fetchProfileMock,
}));

vi.mock("./instagramToken.js", () => ({
  getInstagramTokenHealth: getTokenHealthMock,
}));

vi.mock("../config.js", () => ({
  config: {
    coordsPepper: "test-pepper",
    instagramHandle: "knowhere.space",
  },
}));

import {
  createPairingSession,
  disconnectInstagramForUser,
  extractPairingCodeFromText,
  generatePairingCode,
  getInstagramStatusForUser,
  hashPairingCode,
  normalizePairingCode,
  redeemPairingCode,
} from "./instagramLinking.js";

describe("instagramLinking service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    codeDeleteManyMock.mockResolvedValue({ deletedCount: 0 });
    codeUpdateManyMock.mockResolvedValue({ modifiedCount: 0 });
    attemptDeleteOneMock.mockResolvedValue({});
    getTokenHealthMock.mockResolvedValue({
      configured: true,
      tokenStatus: "active",
      expiresAt: null,
      lastRefreshedAt: null,
    });
  });

  it("generates, normalizes, extracts, and hashes pairing codes securely", () => {
    const code = generatePairingCode();
    expect(code).toMatch(/^KH-[A-HJ-NP-Z2-9]{8}$/);
    expect(normalizePairingCode(code.toLowerCase().replace("-", " "))).toBe(code);
    expect(extractPairingCodeFromText(`Hi Knowhere, here is my code ${code.toLowerCase()}!`)).toBe(code);
    expect(extractPairingCodeFromText("just saying hi")).toBeNull();
    expect(hashPairingCode(code)).not.toContain(code);
    expect(hashPairingCode(code)).toBe(hashPairingCode(code));
  });

  it("creates pairing session when unlinked and rejects when already linked", async () => {
    linkFindOneMock.mockResolvedValueOnce(null);
    codeCreateMock.mockResolvedValueOnce({});

    const session = await createPairingSession("user-1");
    expect(session.code).toMatch(/^KH-[A-HJ-NP-Z2-9]{8}$/);
    expect(session.instagramHandle).toBe("knowhere.space");
    expect(codeUpdateManyMock).toHaveBeenCalledWith(
      { userId: "user-1", status: "pending" },
      { $set: { status: "revoked" } }
    );
    expect(codeCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user-1",
        codeHash: hashPairingCode(session.code),
        status: "pending",
      })
    );

    linkFindOneMock.mockResolvedValueOnce({ userId: "user-1", igsid: "ig-1" });
    await expect(createPairingSession("user-1")).rejects.toThrow(/already connected/i);
  });

  it("redeems valid pairing code once, fetches profile, and blocks duplicate/conflicting links", async () => {
    const code = "KH-ABCD2345";
    attemptFindOneMock.mockResolvedValue(null);
    codeFindOneMock.mockResolvedValueOnce({ _id: "pc-1", userId: "user-1" });
    linkFindOneMock.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    codeFindOneAndUpdateMock.mockResolvedValueOnce({ _id: "pc-1", userId: "user-1", status: "consumed" });
    fetchProfileMock.mockResolvedValueOnce({
      igsid: "ig-999",
      username: "siddu",
      displayName: "Siddu",
      profilePicUrl: "https://example.com/pic.jpg",
    });
    linkCreateMock.mockResolvedValueOnce({
      userId: "user-1",
      igsid: "ig-999",
      username: "siddu",
      linkedAt: new Date(),
    });

    const okRes = await redeemPairingCode("ig-999", code);
    expect(okRes.ok).toBe(true);
    if (okRes.ok) {
      expect(okRes.userId).toBe("user-1");
      expect(okRes.replyText).toMatch(/Connected!/i);
    }

    // Reusing same code fails because pending code is no longer found
    codeFindOneMock.mockResolvedValueOnce(null);
    attemptFindOneAndUpdateMock.mockResolvedValueOnce({});
    const reused = await redeemPairingCode("ig-999", code);
    expect(reused.ok).toBe(false);
    if (!reused.ok) expect(reused.reason).toBe("invalid_or_expired");

    // Conflict: Instagram account already linked to another Knowhere user
    codeFindOneMock.mockResolvedValueOnce({ _id: "pc-2", userId: "user-2" });
    linkFindOneMock.mockResolvedValueOnce({ userId: "user-1", igsid: "ig-999" }).mockResolvedValueOnce(null);
    const conflict = await redeemPairingCode("ig-999", "KH-WXYZ6789");
    expect(conflict.ok).toBe(false);
    if (!conflict.ok) expect(conflict.reason).toBe("ig_already_linked");
    expect(codeFindOneAndUpdateMock).toHaveBeenCalledTimes(1); // Never consumed on conflict
  });

  it("enforces brute-force lockout after 5 invalid attempts", async () => {
    attemptFindOneMock.mockResolvedValueOnce({
      igsid: "ig-bad",
      failedCount: 4,
      windowStartAt: new Date(),
      lockedUntil: null,
    });
    codeFindOneMock.mockResolvedValueOnce(null);
    attemptFindOneAndUpdateMock.mockResolvedValueOnce({});

    const fifth = await redeemPairingCode("ig-bad", "KH-BADCODE1");
    expect(fifth.ok).toBe(false);
    if (!fifth.ok) expect(fifth.reason).toBe("locked_out");

    // Subsequent attempt while lockedUntil is in the future short-circuits immediately
    attemptFindOneMock.mockResolvedValueOnce({
      igsid: "ig-bad",
      failedCount: 5,
      windowStartAt: new Date(),
      lockedUntil: new Date(Date.now() + 10 * 60_000),
    });
    const locked = await redeemPairingCode("ig-bad", "KH-ABCD2345");
    expect(locked.ok).toBe(false);
    if (!locked.ok) expect(locked.reason).toBe("locked_out");
    expect(codeFindOneMock).toHaveBeenCalledTimes(1);
  });

  it("returns status and disconnects user cleanly", async () => {
    linkFindOneMock.mockResolvedValueOnce({
      userId: "user-1",
      igsid: "ig-1",
      username: "siddu",
      displayName: "Siddu",
      profilePicUrl: null,
      linkedAt: new Date("2026-01-01T00:00:00Z"),
      lastInteractionAt: null,
      preferences: { autoSave: true, saveReels: false, savePosts: true, defaultCategoryId: null },
    });
    codeFindOneMock.mockReturnValueOnce({ sort: vi.fn().mockResolvedValue(null) });

    const status = await getInstagramStatusForUser("user-1");
    expect(status.connected).toBe(true);
    expect(status.account?.username).toBe("siddu");
    expect(status.preferences.saveReels).toBe(false);

    linkDeleteOneMock.mockResolvedValueOnce({ deletedCount: 1 });
    codeDeleteManyMock.mockResolvedValueOnce({ deletedCount: 1 });
    const disc = await disconnectInstagramForUser("user-1");
    expect(disc.disconnected).toBe(true);
  });
});
