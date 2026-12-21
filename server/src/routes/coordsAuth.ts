import { Router } from "express";
import { User } from "../models/index.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { requireAuth, setAuthCookie } from "../middleware/auth.js";
import { firebaseAuth } from "../firebase.js";
import { coordsLookup, hashCoords, parseCoords, verifyCoords } from "../services/coords.js";
import { findAvailableCoords } from "../services/coordsSuggestions.js";
import { ensureFirebaseRecoveryAccount } from "../services/firebaseRecovery.js";
import {
  consumeChallenge,
  createPasskeyAuthenticationOptions,
  createPasskeyRegistrationOptions,
  storeChallenge,
  verifyPasskeyAuthentication,
  verifyPasskeyRegistration,
} from "../services/passkeys.js";
import { createCoordsUser } from "../services/users.js";

const coordsProviders = ["code", "coords"] as const;
const recoveryMessage = "If an account exists for that email, a recovery link is on its way.";

export const coordsAuthRouter = Router();

coordsAuthRouter.get("/suggestions", rateLimit("coords-suggestions", 30, 60_000), async (req, res) => {
  const count = Math.min(Math.max(Number(req.query.count ?? 4), 1), 8);
  const suggestions = await findAvailableCoords(count);
  if (suggestions.length < count) {
    return res.status(503).json({ error: "Could not find enough available Coords. Try again." });
  }
  res.json({ suggestions });
});

coordsAuthRouter.post("/enter", rateLimit("coords-enter", 20, 60_000), async (req, res) => {
  const coords = parseCoords(String(req.body.coords ?? req.body.code ?? ""));
  if (!coords) return res.status(400).json({ error: "Coords look like AB-1234 — two letters and four numbers." });

  const email = String(req.body.email ?? "").trim().toLowerCase();
  const lookup = coordsLookup(coords);
  const existing = await User.findOne({ accessCodeLookup: lookup, authProvider: { $in: coordsProviders } });

  if (existing) {
    if (!existing.accessCodeHash || !(await verifyCoords(coords, existing.accessCodeHash))) {
      return res.status(401).json({ error: "Those Coords did not match." });
    }
    if ((existing.passkeys?.length ?? 0) > 0) {
      return res.status(403).json({
        error: "Passkey verification is required for these Coords.",
        requiresPasskey: true,
      });
    }
    setAuthCookie(res, existing.uid);
    return res.json({ ok: true, needsPasskeySetup: true });
  }

  if (!email) return res.json({ needsEmail: true });

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: "Enter a valid recovery email." });
  }

  const idToken = String(req.body.idToken ?? "");
  if (!idToken) return res.status(400).json({ error: "Account verification is required." });

  try {
    const decoded = await firebaseAuth().verifyIdToken(idToken);
    const tokenEmail = decoded.email?.trim().toLowerCase();
    if (!tokenEmail || tokenEmail !== email) {
      return res.status(400).json({ error: "Recovery email does not match verification." });
    }

    const user = await createCoordsUser(coords, email, decoded.uid);
    setAuthCookie(res, user.uid);
    res.status(201).json({ ok: true, created: true });
  } catch (error) {
    if (idToken) {
      try {
        const decoded = await firebaseAuth().verifyIdToken(idToken);
        await firebaseAuth().deleteUser(decoded.uid).catch(() => undefined);
      } catch { /* ignore cleanup errors */ }
    }
    res.status(400).json({ error: error instanceof Error ? error.message : "Could not open Knowhere." });
  }
});

coordsAuthRouter.post("/recover/prepare", rateLimit("coords-recover", 5, 60_000), async (req, res) => {
  const email = String(req.body.email ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: "Enter a valid email address." });
  }

  const user = await User.findOne({ email, authProvider: { $in: coordsProviders } });
  if (user) {
    try {
      user.firebaseUid = await ensureFirebaseRecoveryAccount(email, user.firebaseUid);
      await user.save();
    } catch {
      // Still return a generic message — do not reveal account state.
    }
  }

  res.json({ ok: true, message: recoveryMessage });
});

coordsAuthRouter.post("/recover/identify", rateLimit("coords-recover-identify", 10, 60_000), async (req, res) => {
  const idToken = String(req.body.idToken ?? "");
  if (!idToken) return res.status(400).json({ error: "Recovery verification is required." });

  try {
    const decoded = await firebaseAuth().verifyIdToken(idToken);
    const email = decoded.email?.trim().toLowerCase();
    if (!email) return res.status(401).json({ error: "Recovery verification failed." });

    const user = await User.findOne({ email, authProvider: { $in: coordsProviders } });
    if (!user) return res.status(404).json({ error: "No Coords account found for this email." });
    if (user.firebaseUid && user.firebaseUid !== decoded.uid) {
      return res.status(403).json({ error: "Recovery verification failed." });
    }

    res.json({
      ok: true,
      coords: user.displayName,
      hasPasskeys: (user.passkeys?.length ?? 0) > 0,
    });
  } catch {
    res.status(401).json({ error: "Invalid or expired recovery link. Request a new one." });
  }
});

coordsAuthRouter.post("/recover/complete", rateLimit("coords-recover-complete", 10, 60_000), async (req, res) => {
  const idToken = String(req.body.idToken ?? "");
  const rawCoords = String(req.body.coords ?? "").trim();
  const coords = rawCoords ? parseCoords(rawCoords) : null;
  if (!idToken) return res.status(400).json({ error: "Recovery verification is required." });
  if (rawCoords && !coords) return res.status(400).json({ error: "Coords look like AB-1234 — two letters and four numbers." });

  try {
    const decoded = await firebaseAuth().verifyIdToken(idToken);
    const email = decoded.email?.trim().toLowerCase();
    if (!email) return res.status(401).json({ error: "Recovery verification failed." });

    const user = await User.findOne({ email, authProvider: { $in: coordsProviders } });
    if (!user) return res.status(404).json({ error: "No Coords account found for this email." });
    if (user.firebaseUid && user.firebaseUid !== decoded.uid) {
      return res.status(403).json({ error: "Recovery verification failed." });
    }

    if (coords) {
      const lookup = coordsLookup(coords);
      const taken = await User.findOne({ accessCodeLookup: lookup, uid: { $ne: user.uid } });
      if (taken) return res.status(400).json({ error: "Those Coords are already claimed. Try another pair." });
      user.accessCodeLookup = lookup;
      user.accessCodeHash = await hashCoords(coords);
      user.displayName = coords;
    }

    if (!user.firebaseUid) user.firebaseUid = decoded.uid;
    if (req.body.revokePasskeys === true) {
      user.passkeys = [] as any;
    }
    await user.save();

    setAuthCookie(res, user.uid);
    res.json({ ok: true, coords: user.displayName, passkeysRevoked: req.body.revokePasskeys === true });
  } catch {
    res.status(401).json({ error: "Invalid or expired recovery link. Request a new one." });
  }
});

// --- WebAuthn Passkey Endpoints for Coords Accounts ---

coordsAuthRouter.post("/passkey/register/options", rateLimit("coords-pk-reg-opt", 20, 60_000), async (req, res) => {
  const coords = parseCoords(String(req.body.coords ?? ""));
  if (!coords) return res.status(400).json({ error: "Coords look like AB-1234 — two letters and four numbers." });

  const email = String(req.body.email ?? "").trim().toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: "Enter a valid recovery email." });
  }

  const lookup = coordsLookup(coords);
  const existingCoords = await User.findOne({ accessCodeLookup: lookup });
  if (existingCoords) {
    return res.status(400).json({ error: "Those Coords are already claimed. Try another pair." });
  }

  if (email) {
    const existingEmail = await User.findOne({ email, authProvider: { $in: coordsProviders } });
    if (existingEmail) {
      return res.status(400).json({ error: "An account with this email already exists. Recover your Coords instead." });
    }
  }

  const userIdSeed = `new:${lookup}:${Date.now()}`;
  const options = await createPasskeyRegistrationOptions({ coords, userIdSeed, req });
  const challengeId = storeChallenge({
    challenge: options.challenge,
    kind: "register",
    coords,
    email: email || undefined,
  });

  res.json({ challengeId, options });
});

coordsAuthRouter.post("/passkey/register/verify", rateLimit("coords-pk-reg-ver", 20, 60_000), async (req, res) => {
  const challengeId = String(req.body.challengeId ?? "");
  const deviceName = String(req.body.deviceName ?? "Primary device").trim();
  const registrationResponse = req.body.response;
  if (!challengeId || !registrationResponse) {
    return res.status(400).json({ error: "Passkey registration payload is required." });
  }

  const pending = consumeChallenge(challengeId, "register");
  if (!pending || !pending.coords) {
    return res.status(400).json({ error: "Passkey registration expired. Try again." });
  }

  try {
    const passkey = await verifyPasskeyRegistration({
      response: registrationResponse,
      expectedChallenge: pending.challenge,
      req,
      deviceName,
    });
    const user = await createCoordsUser(pending.coords, pending.email ?? null, null, passkey);
    setAuthCookie(res, user.uid);
    res.status(201).json({ ok: true, created: true, coords: pending.coords });
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : "Passkey registration failed." });
  }
});

coordsAuthRouter.post("/passkey/login/options", rateLimit("coords-pk-log-opt", 30, 60_000), async (req, res) => {
  const rawCoords = String(req.body.coords ?? "").trim();
  if (!rawCoords) {
    // Discoverable passkey login (1-tap without typing Coords)
    const options = await createPasskeyAuthenticationOptions({ req });
    const challengeId = storeChallenge({ challenge: options.challenge, kind: "login" });
    return res.json({ challengeId, options });
  }

  const coords = parseCoords(rawCoords);
  if (!coords) return res.status(400).json({ error: "Coords look like AB-1234 — two letters and four numbers." });

  const lookup = coordsLookup(coords);
  const existing = await User.findOne({ accessCodeLookup: lookup, authProvider: { $in: coordsProviders } });
  if (!existing) {
    return res.json({ isNewCoords: true });
  }

  if (!existing.passkeys || existing.passkeys.length === 0) {
    return res.json({ legacyNoPasskey: true });
  }

  const options = await createPasskeyAuthenticationOptions({
    allowPasskeys: existing.passkeys as any,
    req,
  });
  const challengeId = storeChallenge({
    challenge: options.challenge,
    kind: "login",
    uid: existing.uid,
  });

  res.json({ challengeId, options });
});

coordsAuthRouter.post("/passkey/login/verify", rateLimit("coords-pk-log-ver", 30, 60_000), async (req, res) => {
  const challengeId = String(req.body.challengeId ?? "");
  const authResponse = req.body.response;
  if (!challengeId || !authResponse?.id) {
    return res.status(400).json({ error: "Passkey verification payload is required." });
  }

  const pending = consumeChallenge(challengeId, "login");
  if (!pending) {
    return res.status(400).json({ error: "Passkey challenge expired. Try again." });
  }

  const credentialId = String(authResponse.id);
  const query: any = {
    authProvider: { $in: coordsProviders },
    "passkeys.credentialId": credentialId,
  };
  if (pending.uid) query.uid = pending.uid;

  const user = await User.findOne(query);
  if (!user) {
    return res.status(401).json({ error: "No matching passkey found." });
  }

  const passkey = user.passkeys.find((p) => p.credentialId === credentialId);
  if (!passkey) {
    return res.status(401).json({ error: "No matching passkey found." });
  }

  try {
    const newCounter = await verifyPasskeyAuthentication({
      response: authResponse,
      expectedChallenge: pending.challenge,
      passkey: passkey as any,
      req,
    });
    passkey.counter = newCounter;
    await user.save();

    setAuthCookie(res, user.uid);
    res.json({ ok: true, uid: user.uid });
  } catch (error) {
    res.status(401).json({ error: error instanceof Error ? error.message : "Passkey verification failed." });
  }
});

coordsAuthRouter.get("/passkeys", requireAuth, async (req, res) => {
  const user = await User.findOne({ uid: req.auth!.uid });
  if (!user) return res.status(404).json({ error: "User not found." });

  res.json({
    recoveryEmail: user.email || null,
    passkeys: (user.passkeys ?? []).map((p) => ({
      credentialId: p.credentialId,
      deviceName: p.deviceName || "Passkey",
      createdAt: p.createdAt,
    })),
  });
});

coordsAuthRouter.post("/passkey/add/options", requireAuth, async (req, res) => {
  const user = await User.findOne({ uid: req.auth!.uid });
  if (!user) return res.status(404).json({ error: "User not found." });
  if (!coordsProviders.includes(user.authProvider as any)) {
    return res.status(400).json({ error: "Passkeys are only used for Coords accounts." });
  }

  const options = await createPasskeyRegistrationOptions({
    coords: user.displayName,
    userIdSeed: user.uid,
    existingPasskeys: user.passkeys as any,
    req,
  });
  const challengeId = storeChallenge({
    challenge: options.challenge,
    kind: "add",
    uid: user.uid,
  });
  res.json({ challengeId, options });
});

coordsAuthRouter.post("/passkey/add/verify", requireAuth, async (req, res) => {
  const challengeId = String(req.body.challengeId ?? "");
  const deviceName = String(req.body.deviceName ?? "New device").trim();
  const registrationResponse = req.body.response;
  if (!challengeId || !registrationResponse) {
    return res.status(400).json({ error: "Passkey payload is required." });
  }

  const pending = consumeChallenge(challengeId, "add");
  if (!pending || pending.uid !== req.auth!.uid) {
    return res.status(400).json({ error: "Passkey challenge expired. Try again." });
  }

  const user = await User.findOne({ uid: req.auth!.uid });
  if (!user) return res.status(404).json({ error: "User not found." });

  try {
    const passkey = await verifyPasskeyRegistration({
      response: registrationResponse,
      expectedChallenge: pending.challenge,
      req,
      deviceName,
    });
    user.passkeys.push(passkey as any);
    await user.save();
    res.json({
      ok: true,
      passkey: {
        credentialId: passkey.credentialId,
        deviceName: passkey.deviceName,
        createdAt: passkey.createdAt,
      },
    });
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : "Could not add passkey." });
  }
});

coordsAuthRouter.delete("/passkeys/:credentialId", requireAuth, async (req, res) => {
  const user = await User.findOne({ uid: req.auth!.uid });
  if (!user) return res.status(404).json({ error: "User not found." });

  if (user.passkeys.length <= 1) {
    return res.status(400).json({ error: "Keep at least one passkey so you don't lose access to your account." });
  }

  const before = user.passkeys.length;
  user.passkeys = user.passkeys.filter((p) => p.credentialId !== req.params.credentialId) as any;
  if (user.passkeys.length === before) {
    return res.status(404).json({ error: "Passkey not found." });
  }
  await user.save();
  res.json({ ok: true });
});

coordsAuthRouter.post("/recovery-email", requireAuth, async (req, res) => {
  const user = await User.findOne({ uid: req.auth!.uid });
  if (!user) return res.status(404).json({ error: "User not found." });
  if (!coordsProviders.includes(user.authProvider as any)) {
    return res.status(400).json({ error: "Recovery email only applies to Coords accounts." });
  }

  const email = String(req.body.email ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: "Enter a valid email address." });
  }

  const existing = await User.findOne({
    email,
    authProvider: { $in: coordsProviders },
    uid: { $ne: user.uid },
  });
  if (existing) {
    return res.status(400).json({ error: "That email is already linked to another Coords account." });
  }

  user.email = email;
  await user.save();
  res.json({ ok: true, recoveryEmail: email });
});
