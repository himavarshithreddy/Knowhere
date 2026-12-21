import { Router } from "express";
import { clearAuthCookie, requireAuth, setAuthCookie } from "../middleware/auth.js";
import { firebaseAuth } from "../firebase.js";
import { User } from "../models/index.js";
import { bootstrapGoogleUser } from "../services/users.js";
import { userToProfile } from "../utils/serialize.js";

export const authRouter = Router();

authRouter.post("/session", async (req, res) => {
  const idToken = String(req.body.idToken ?? "");
  if (!idToken) return res.status(400).json({ error: "ID token is required." });

  try {
    const decoded = await firebaseAuth().verifyIdToken(idToken);
    const user = await bootstrapGoogleUser(decoded);
    setAuthCookie(res, user.uid);
    res.json({ ok: true });
  } catch {
    res.status(401).json({ error: "Invalid or expired sign-in. Try again." });
  }
});

authRouter.post("/logout", (_req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

authRouter.get("/me", requireAuth, async (req, res) => {
  const user = await User.findOne({ uid: req.auth!.uid });
  if (!user) return res.status(404).json({ error: "User not found." });
  res.json({
    uid: user.uid,
    displayName: user.displayName,
    email: user.email,
    photoURL: user.photoURL,
    authProvider: user.authProvider,
    linkedGoogleEmail: user.linkedGoogleEmail ?? null,
    passkeyCount: user.passkeys?.length ?? 0,
    profile: userToProfile(user)
  });
});

authRouter.post("/link-google", requireAuth, async (req, res) => {
  const idToken = String(req.body.idToken ?? "");
  if (!idToken) return res.status(400).json({ error: "Google ID token is required." });

  const user = await User.findOne({ uid: req.auth!.uid });
  if (!user) return res.status(404).json({ error: "User not found." });
  if (user.authProvider === "google") {
    return res.status(400).json({ error: "This account is already a Google account." });
  }

  try {
    const decoded = await firebaseAuth().verifyIdToken(idToken);
    const conflict = await User.findOne({
      $or: [{ uid: decoded.uid }, { firebaseUid: decoded.uid }],
      uid: { $ne: user.uid },
    });
    if (conflict) {
      return res.status(400).json({ error: "This Google account is already linked to another Knowhere space." });
    }

    user.firebaseUid = decoded.uid;
    user.linkedGoogleEmail = decoded.email ?? null;
    if (!user.email && decoded.email) {
      user.email = decoded.email.trim().toLowerCase();
    }
    await user.save();

    res.json({
      ok: true,
      linkedGoogleEmail: user.linkedGoogleEmail,
      email: user.email,
    });
  } catch {
    res.status(401).json({ error: "Could not verify Google account. Try again." });
  }
});

authRouter.delete("/link-google", requireAuth, async (req, res) => {
  const user = await User.findOne({ uid: req.auth!.uid });
  if (!user) return res.status(404).json({ error: "User not found." });
  if (user.authProvider === "google") {
    return res.status(400).json({ error: "Cannot unlink primary Google sign-in." });
  }

  user.firebaseUid = undefined;
  user.linkedGoogleEmail = null;
  await user.save();
  res.json({ ok: true });
});
