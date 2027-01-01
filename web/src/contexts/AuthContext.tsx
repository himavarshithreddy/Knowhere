import { useCallback, useContext, useEffect, useRef, useState, createContext, type ReactNode } from "react";
import {
  GoogleAuthProvider, isSignInWithEmailLink,
  onAuthStateChanged, sendSignInLinkToEmail, setPersistence, browserLocalPersistence,
  signInWithEmailLink, signInWithPopup, signOut
} from "firebase/auth";
import { startAuthentication, startRegistration } from "@simplewebauthn/browser";
import { api, type AuthUser } from "../lib/api";
import { auth } from "../lib/firebase";
import { formatWebAuthnError } from "../lib/webauthnError";

const RECOVERY_EMAIL_KEY = "knowhereRecoveryEmail";
const recoveryMessage = "If an account exists for that email, a recovery link is on its way.";

type AuthState = {
  user: AuthUser | null;
  loading: boolean;
  signInWithGoogle: () => Promise<void>;
  enterWithCoords: (coords: string, email?: string) => Promise<{ needsEmail: true } | { ok: true; created: boolean }>;
  signInWithPasskey: (coords?: string) => Promise<{ ok: true }>;
  registerCoordsWithPasskey: (coords: string, email?: string) => Promise<{ ok: true; created: true }>;
  refreshUser: () => Promise<unknown>;
  requestCoordsRecovery: (email: string) => Promise<string>;
  verifyRecoveryLink: (link: string, email?: string) => Promise<{ email: string; coords: string; hasPasskeys: boolean }>;
  completeCoordsRecovery: (coords?: string, revokePasskeys?: boolean) => Promise<void>;
  linkGoogleAccount: () => Promise<void>;
  unlinkGoogleAccount: () => Promise<void>;
  logOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

const toAuthUser = (session: Awaited<ReturnType<typeof api.getMe>>): AuthUser => ({
  uid: session.uid,
  displayName: session.displayName,
  email: session.email,
  photoURL: session.photoURL,
  authProvider: session.authProvider,
  linkedGoogleEmail: session.linkedGoogleEmail ?? null,
});

function generatedPassword() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const firebaseSessionPaused = useRef(false);

  const refreshUser = useCallback(async () => {
    const session = await api.getMe();
    setUser(toAuthUser(session));
    return session;
  }, []);

  useEffect(() => {
    let active = true;
    refreshUser()
      .catch(() => active && setUser(null))
      .finally(() => active && setLoading(false));

    const unsub = auth
      ? onAuthStateChanged(auth, async (firebaseUser) => {
          if (!firebaseUser || !active || firebaseSessionPaused.current) return;
          try {
            const idToken = await firebaseUser.getIdToken();
            await api.createSession(idToken);
            if (active) await refreshUser();
          } catch {
            if (active) setUser(null);
          }
        })
      : () => {};

    return () => { active = false; unsub(); };
  }, [refreshUser]);

  const signInWithGoogle = async () => {
    if (!auth) throw new Error("Firebase Google Sign-In is not configured.");
    await setPersistence(auth, browserLocalPersistence);
    await signInWithPopup(auth, new GoogleAuthProvider());
  };

  const registerCoordsWithPasskey = async (coords: string, email?: string) => {
    const { challengeId, options } = await api.passkeyRegisterOptions(coords, email);
    let registrationResponse;
    try {
      registrationResponse = await startRegistration({ optionsJSON: options });
    } catch (err) {
      throw new Error(formatWebAuthnError(err, "register"));
    }
    const deviceName = navigator.userAgent.includes("Mobile") ? "Mobile Browser" : "Web Browser";
    await api.passkeyRegisterVerify(challengeId, registrationResponse, deviceName);
    const session = await refreshUser();
    window.localStorage.setItem(`knowhere_device_passkey_${session.uid}`, "1");
    return { ok: true as const, created: true as const };
  };

  const signInWithPasskey = async (coords?: string) => {
    const optRes = await api.passkeyLoginOptions(coords);
    if (!optRes.challengeId || !optRes.options) {
      throw new Error("No passkey found for these Coords.");
    }
    let authResponse;
    try {
      authResponse = await startAuthentication({ optionsJSON: optRes.options });
    } catch (err) {
      throw new Error(formatWebAuthnError(err, "login"));
    }
    await api.passkeyLoginVerify(optRes.challengeId, authResponse);
    await refreshUser();
    return { ok: true as const };
  };

  const enterWithCoords = async (coords: string, email?: string) => {
    if (email !== undefined) {
      return registerCoordsWithPasskey(coords, email || undefined);
    }

    const optRes = await api.passkeyLoginOptions(coords);
    if (optRes.isNewCoords) {
      return { needsEmail: true as const };
    }
    if (optRes.legacyNoPasskey) {
      const result = await api.coordsEnter(coords);
      if ("needsEmail" in result) return result;
      await refreshUser();
      return result;
    }
    if (!optRes.challengeId || !optRes.options) {
      throw new Error("Passkey verification is required.");
    }
    let authResponse;
    try {
      authResponse = await startAuthentication({ optionsJSON: optRes.options });
    } catch (err) {
      throw new Error(formatWebAuthnError(err, "login"));
    }
    await api.passkeyLoginVerify(optRes.challengeId, authResponse);
    await refreshUser();
    return { ok: true as const, created: false };
  };

  const requestCoordsRecovery = async (email: string) => {
    const normalized = email.trim().toLowerCase();
    const result = await api.coordsRecoverPrepare(normalized);
    window.localStorage.setItem(RECOVERY_EMAIL_KEY, normalized);
    await sendSignInLinkToEmail(auth, normalized, {
      url: `${window.location.origin}/recover?mode=beacon`,
      handleCodeInApp: true
    });
    return result.message ?? recoveryMessage;
  };

  const verifyRecoveryLink = async (link: string, emailHint?: string) => {
    if (!isSignInWithEmailLink(auth, link)) {
      throw new Error("This recovery link is invalid or has expired.");
    }

    const stored = window.localStorage.getItem(RECOVERY_EMAIL_KEY) ?? "";
    const email = (emailHint ?? stored).trim().toLowerCase();
    if (!email) throw new Error("Enter the recovery email you used.");

    firebaseSessionPaused.current = true;
    const result = await signInWithEmailLink(auth, email, link);
    window.localStorage.removeItem(RECOVERY_EMAIL_KEY);
    const idToken = await result.user.getIdToken();
    const identified = await api.coordsRecoverIdentify(idToken);
    return {
      email: result.user.email ?? email,
      coords: identified.coords,
      hasPasskeys: identified.hasPasskeys,
    };
  };

  const completeCoordsRecovery = async (coords?: string, revokePasskeys?: boolean) => {
    if (!auth.currentUser) throw new Error("Recovery verification is required.");
    try {
      const idToken = await auth.currentUser.getIdToken();
      await api.coordsRecoverComplete(coords, idToken, revokePasskeys);
      await signOut(auth);
      await refreshUser();
    } finally {
      firebaseSessionPaused.current = false;
    }
  };

  const linkGoogleAccount = async () => {
    firebaseSessionPaused.current = true;
    try {
      await setPersistence(auth, browserLocalPersistence);
      const cred = await signInWithPopup(auth, new GoogleAuthProvider());
      const idToken = await cred.user.getIdToken();
      await api.linkGoogle(idToken);
      await signOut(auth);
      await refreshUser();
    } finally {
      firebaseSessionPaused.current = false;
    }
  };

  const unlinkGoogleAccount = async () => {
    await api.unlinkGoogle();
    await refreshUser();
  };

  const logOut = async () => {
    await api.logout().catch(() => undefined);
    if (auth.currentUser) await signOut(auth);
    setUser(null);
  };

  return <AuthContext.Provider value={{
    user, loading, signInWithGoogle, enterWithCoords, signInWithPasskey, registerCoordsWithPasskey, refreshUser, requestCoordsRecovery, verifyRecoveryLink, completeCoordsRecovery, linkGoogleAccount, unlinkGoogleAccount, logOut
  }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
};
