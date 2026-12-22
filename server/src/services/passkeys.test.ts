import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const { verifyRegMock, verifyAuthMock } = vi.hoisted(() => ({
  verifyRegMock: vi.fn(),
  verifyAuthMock: vi.fn(),
}));

vi.mock("@simplewebauthn/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@simplewebauthn/server")>();
  return {
    ...actual,
    verifyRegistrationResponse: verifyRegMock,
    verifyAuthenticationResponse: verifyAuthMock,
  };
});

import {
  storeChallenge,
  consumeChallenge,
  getRpConfig,
  createPasskeyRegistrationOptions,
  verifyPasskeyRegistration,
  createPasskeyAuthenticationOptions,
  verifyPasskeyAuthentication,
} from "./passkeys.js";

describe("Passkeys Service", () => {
  const prevApkHash = process.env.ANDROID_APK_KEY_HASH;

  beforeEach(() => {
    delete process.env.ANDROID_APK_KEY_HASH;
  });

  afterEach(() => {
    if (prevApkHash !== undefined) process.env.ANDROID_APK_KEY_HASH = prevApkHash;
    else delete process.env.ANDROID_APK_KEY_HASH;
  });

  it("stores and consumes a challenge once", () => {
    const id = storeChallenge({ challenge: "abc123", kind: "register", coords: "AB-1234" });
    const consumed = consumeChallenge(id, "register");
    expect(consumed).not.toBeNull();
    expect(consumed?.challenge).toBe("abc123");
    expect(consumed?.coords).toBe("AB-1234");

    // Replay must fail
    expect(consumeChallenge(id, "register")).toBeNull();
  });

  it("rejects consuming a challenge with the wrong kind", () => {
    const id = storeChallenge({ challenge: "xyz", kind: "login", uid: "u1" });
    expect(consumeChallenge(id, "register")).toBeNull();
    // Note: consumeChallenge deletes on lookup, so subsequent login lookup is also null
    expect(consumeChallenge(id, "login")).toBeNull();
  });

  it("returns null for unknown challengeId", () => {
    expect(consumeChallenge("non-existent", "login")).toBeNull();
  });

  it("includes localhost rpID for localhost requests and ANDROID_APK_KEY_HASH origin when configured", () => {
    process.env.ANDROID_APK_KEY_HASH = "test-hash-123";
    const cfg = getRpConfig({ hostname: "localhost", headers: {} } as any);
    expect(cfg.rpID).toBe("localhost");
    expect(cfg.rpName).toBe("Knowhere");
    expect(cfg.expectedOrigins).toContain("android:apk-key-hash:test-hash-123");
  });

  it("includes WEBAUTHN_EXTRA_ORIGINS and req.headers.origin in getRpConfig", () => {
    process.env.WEBAUTHN_EXTRA_ORIGINS = "https://app.knowhere.space, https://staging.knowhere.space";
    const cfg = getRpConfig({ hostname: "theknowhere.space", headers: { origin: "https://custom.example" } } as any);
    delete process.env.WEBAUTHN_EXTRA_ORIGINS;
    expect(cfg.expectedOrigins).toContain("https://app.knowhere.space");
    expect(cfg.expectedOrigins).toContain("https://custom.example");
  });

  it("creates registration & authentication options and verifies registration/authentication responses", async () => {
    const regOpts = await createPasskeyRegistrationOptions({
      coords: "AB-1234",
      userIdSeed: "seed-1",
      existingPasskeys: [
        { credentialId: "c1", publicKey: "pk", counter: 0, transports: ["internal"], deviceName: "Phone", createdAt: new Date() },
      ],
      req: { hostname: "localhost", headers: {} } as any,
    });
    expect(regOpts.challenge).toBeTruthy();
    expect(regOpts.excludeCredentials).toHaveLength(1);

    verifyRegMock.mockResolvedValueOnce({
      verified: true,
      registrationInfo: {
        credential: { id: "new-cred", publicKey: new Uint8Array([1, 2, 3]), counter: 5 },
      },
    });
    const stored = await verifyPasskeyRegistration({
      response: { id: "new-cred", response: { transports: ["internal"] } } as any,
      expectedChallenge: regOpts.challenge,
      deviceName: "Laptop",
    });
    expect(stored.credentialId).toBe("new-cred");
    expect(stored.counter).toBe(5);
    expect(stored.deviceName).toBe("Laptop");

    verifyRegMock.mockResolvedValueOnce({ verified: false });
    await expect(
      verifyPasskeyRegistration({ response: { response: {} } as any, expectedChallenge: "c" })
    ).rejects.toThrow("Passkey registration could not be verified.");

    const authOpts = await createPasskeyAuthenticationOptions({
      allowPasskeys: [stored],
      req: { hostname: "localhost", headers: {} } as any,
    });
    expect(authOpts.allowCredentials).toHaveLength(1);

    verifyAuthMock.mockResolvedValueOnce({ verified: true, authenticationInfo: { newCounter: 6 } });
    const nextCounter = await verifyPasskeyAuthentication({
      response: { id: "new-cred" } as any,
      expectedChallenge: authOpts.challenge,
      passkey: stored,
    });
    expect(nextCounter).toBe(6);

    verifyAuthMock.mockResolvedValueOnce({ verified: false });
    await expect(
      verifyPasskeyAuthentication({ response: {} as any, expectedChallenge: "c", passkey: stored })
    ).rejects.toThrow("Passkey verification failed.");
  });
});
