import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { storeChallenge, consumeChallenge, getRpConfig } from "./passkeys.js";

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
});
