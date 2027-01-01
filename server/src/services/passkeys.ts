import crypto from "node:crypto";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type AuthenticatorTransport,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import type { Request } from "express";
import { config } from "../config.js";

export interface StoredPasskey {
  credentialId: string;
  publicKey: string;
  counter: number;
  transports: string[];
  deviceName: string;
  createdAt: Date;
}

interface PendingChallenge {
  challenge: string;
  kind: "register" | "login" | "add";
  coords?: string;
  email?: string;
  uid?: string;
  expiresAt: number;
}

const CHALLENGE_TTL_MS = 5 * 60_000;
const challenges = new Map<string, PendingChallenge>();

function pruneChallenges() {
  const now = Date.now();
  for (const [id, entry] of challenges.entries()) {
    if (entry.expiresAt <= now) {
      challenges.delete(id);
    }
  }
}

export function storeChallenge(entry: Omit<PendingChallenge, "expiresAt">): string {
  pruneChallenges();
  const challengeId = crypto.randomUUID();
  challenges.set(challengeId, { ...entry, expiresAt: Date.now() + CHALLENGE_TTL_MS });
  return challengeId;
}

export function consumeChallenge(challengeId: string, expectedKind: PendingChallenge["kind"]): PendingChallenge | null {
  pruneChallenges();
  const entry = challenges.get(challengeId);
  if (!entry) return null;
  challenges.delete(challengeId);
  if (entry.kind !== expectedKind || entry.expiresAt <= Date.now()) {
    return null;
  }
  return entry;
}

export function getRpConfig(req?: Request) {
  const configuredRpId = process.env.WEBAUTHN_RP_ID?.trim();
  let rpID = configuredRpId;
  if (!rpID) {
    try {
      rpID = new URL(config.clientUrl).hostname;
    } catch {
      rpID = "localhost";
    }
  }
  // If request comes from localhost during local dev, allow localhost rpID
  const reqHost = req?.hostname?.trim();
  if (!configuredRpId && (reqHost === "localhost" || reqHost === "127.0.0.1")) {
    rpID = "localhost";
  }

  const origins = new Set<string>([
    config.clientUrl,
    "https://theknowhere.space",
    "https://www.theknowhere.space",
    "http://localhost:5173",
    "http://localhost:3000",
  ]);
  if (process.env.WEBAUTHN_EXTRA_ORIGINS) {
    for (const o of process.env.WEBAUTHN_EXTRA_ORIGINS.split(",")) {
      const trimmed = o.trim();
      if (trimmed) origins.add(trimmed);
    }
  }
  // Include Android APK key hash origin(s) if configured (supports comma-separated list)
  if (process.env.ANDROID_APK_KEY_HASH?.trim()) {
    for (const hash of process.env.ANDROID_APK_KEY_HASH.split(",")) {
      const trimmed = hash.trim();
      if (trimmed) origins.add(`android:apk-key-hash:${trimmed}`);
    }
  }
  // Also auto-derive android:apk-key-hash origins from ANDROID_SHA256_FINGERPRINTS
  if (process.env.ANDROID_SHA256_FINGERPRINTS?.trim()) {
    for (const fp of process.env.ANDROID_SHA256_FINGERPRINTS.split(",")) {
      const hex = fp.trim().replace(/:/g, "");
      if (hex.length === 64) {
        origins.add(`android:apk-key-hash:${Buffer.from(hex, "hex").toString("base64url")}`);
      }
    }
  }
  if (req?.headers.origin) {
    origins.add(req.headers.origin);
  }

  return {
    rpName: "Knowhere",
    rpID,
    expectedOrigins: Array.from(origins),
  };
}

export async function createPasskeyRegistrationOptions(params: {
  coords: string;
  userIdSeed: string;
  existingPasskeys?: StoredPasskey[];
  req?: Request;
}) {
  const { rpName, rpID } = getRpConfig(params.req);
  const options = await generateRegistrationOptions({
    rpName,
    rpID,
    userName: params.coords,
    userDisplayName: `Knowhere (${params.coords})`,
    userID: crypto.createHash("sha256").update(params.userIdSeed).digest(),
    timeout: 300000,
    attestationType: "none",
    authenticatorSelection: {
      residentKey: "required",
      userVerification: "preferred",
    },
    excludeCredentials: (params.existingPasskeys ?? []).map((p) => ({
      id: p.credentialId,
      transports: p.transports as AuthenticatorTransport[],
    })),
  });
  return options;
}

export async function verifyPasskeyRegistration(params: {
  response: RegistrationResponseJSON;
  expectedChallenge: string;
  req?: Request;
  deviceName?: string;
}): Promise<StoredPasskey> {
  const { rpID, expectedOrigins } = getRpConfig(params.req);
  const verification = await verifyRegistrationResponse({
    response: params.response,
    expectedChallenge: params.expectedChallenge,
    expectedOrigin: expectedOrigins,
    expectedRPID: rpID,
    requireUserVerification: false,
  });

  if (!verification.verified || !verification.registrationInfo) {
    throw new Error("Passkey registration could not be verified.");
  }

  const { credential } = verification.registrationInfo;
  return {
    credentialId: credential.id,
    publicKey: Buffer.from(credential.publicKey).toString("base64url"),
    counter: credential.counter,
    transports: params.response.response.transports ?? [],
    deviceName: params.deviceName?.trim() || "Passkey",
    createdAt: new Date(),
  };
}

export async function createPasskeyAuthenticationOptions(params: {
  allowPasskeys?: StoredPasskey[];
  req?: Request;
}) {
  const { rpID } = getRpConfig(params.req);
  return generateAuthenticationOptions({
    rpID,
    userVerification: "preferred",
    timeout: 300000,
    allowCredentials: params.allowPasskeys?.length
      ? params.allowPasskeys.map((p) => ({
          id: p.credentialId,
          transports: p.transports as AuthenticatorTransport[],
        }))
      : [],
  });
}

export async function verifyPasskeyAuthentication(params: {
  response: AuthenticationResponseJSON;
  expectedChallenge: string;
  passkey: StoredPasskey;
  req?: Request;
}) {
  const { rpID, expectedOrigins } = getRpConfig(params.req);
  const verification = await verifyAuthenticationResponse({
    response: params.response,
    expectedChallenge: params.expectedChallenge,
    expectedOrigin: expectedOrigins,
    expectedRPID: rpID,
    credential: {
      id: params.passkey.credentialId,
      publicKey: new Uint8Array(Buffer.from(params.passkey.publicKey, "base64url")),
      counter: params.passkey.counter,
      transports: params.passkey.transports as AuthenticatorTransport[],
    },
    requireUserVerification: false,
  });

  if (!verification.verified) {
    throw new Error("Passkey verification failed.");
  }

  return verification.authenticationInfo.newCounter;
}
