import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, waitFor, act } from "@testing-library/react";
import { AuthProvider, useAuth } from "./AuthContext";

const {
  mockApi,
  mockStartReg,
  mockStartAuth,
  mockSignInPopup,
  mockSendLink,
  mockSignInLink,
  mockIsEmailLink,
  mockSignOut,
  authStateCb,
} = vi.hoisted(() => ({
  mockApi: {
    getMe: vi.fn(),
    createSession: vi.fn(),
    passkeyRegisterOptions: vi.fn(),
    passkeyRegisterVerify: vi.fn(),
    passkeyLoginOptions: vi.fn(),
    passkeyLoginVerify: vi.fn(),
    coordsEnter: vi.fn(),
    coordsRecoverPrepare: vi.fn(),
    coordsRecoverIdentify: vi.fn(),
    coordsRecoverComplete: vi.fn(),
    linkGoogle: vi.fn(),
    unlinkGoogle: vi.fn(),
    logout: vi.fn(),
  },
  mockStartReg: vi.fn(),
  mockStartAuth: vi.fn(),
  mockSignInPopup: vi.fn(),
  mockSendLink: vi.fn(),
  mockSignInLink: vi.fn(),
  mockIsEmailLink: vi.fn(),
  mockSignOut: vi.fn(),
  authStateCb: { fn: null as null | ((u: any) => Promise<void>) },
}));

vi.mock("../lib/api", () => ({ api: mockApi }));
vi.mock("../lib/firebase", () => ({ auth: { currentUser: { getIdToken: async () => "cur-tok" } } }));
vi.mock("firebase/auth", () => ({
  GoogleAuthProvider: class {},
  browserLocalPersistence: {},
  setPersistence: vi.fn().mockResolvedValue(undefined),
  onAuthStateChanged: vi.fn((_auth: any, cb: any) => {
    authStateCb.fn = cb;
    return () => {};
  }),
  signInWithPopup: mockSignInPopup,
  sendSignInLinkToEmail: mockSendLink,
  isSignInWithEmailLink: mockIsEmailLink,
  signInWithEmailLink: mockSignInLink,
  signOut: mockSignOut,
}));
vi.mock("@simplewebauthn/browser", () => ({
  startRegistration: mockStartReg,
  startAuthentication: mockStartAuth,
}));

let authRef: ReturnType<typeof useAuth> | null = null;
function AuthProbe() {
  authRef = useAuth();
  return <div data-testid="uid">{authRef.user?.uid ?? "none"}</div>;
}

describe("AuthContext", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authRef = null;
    localStorage.clear();
    mockApi.getMe.mockResolvedValue({
      uid: "coords_1",
      displayName: "AB-1234",
      email: "a@b.com",
      photoURL: null,
      authProvider: "coords",
    });
  });

  it("loads user on mount, registers & signs in with passkey, and handles new/legacy coords", async () => {
    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );
    await waitFor(() => expect(authRef?.loading).toBe(false));
    expect(authRef?.user?.uid).toBe("coords_1");

    mockApi.passkeyLoginOptions.mockResolvedValueOnce({ isNewCoords: true });
    expect(await authRef!.enterWithCoords("ZZ-9999")).toEqual({ needsEmail: true });

    mockApi.passkeyRegisterOptions.mockResolvedValueOnce({ challengeId: "ch1", options: {} });
    mockStartReg.mockResolvedValueOnce({ id: "cred-1" });
    mockApi.passkeyRegisterVerify.mockResolvedValueOnce({ ok: true });
    await act(async () => {
      const r = await authRef!.enterWithCoords("ZZ-9999", "a@b.com");
      expect(r).toEqual({ ok: true, created: true });
    });

    mockApi.passkeyLoginOptions.mockResolvedValueOnce({ challengeId: "ch2", options: {} });
    mockStartAuth.mockResolvedValueOnce({ id: "cred-1" });
    mockApi.passkeyLoginVerify.mockResolvedValueOnce({ ok: true });
    await act(async () => {
      const r = await authRef!.signInWithPasskey("AB-1234");
      expect(r).toEqual({ ok: true });
    });

    mockApi.passkeyLoginOptions.mockResolvedValueOnce({ legacyNoPasskey: true });
    mockApi.coordsEnter.mockResolvedValueOnce({ ok: true, created: false });
    await act(async () => {
      const r = await authRef!.enterWithCoords("AB-1234");
      expect(r).toEqual({ ok: true, created: false });
    });
  });

  it("handles recovery email flow, link/unlink Google, and logOut", async () => {
    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );
    await waitFor(() => expect(authRef?.loading).toBe(false));

    mockApi.coordsRecoverPrepare.mockResolvedValueOnce({ message: "Sent!" });
    mockSendLink.mockResolvedValueOnce(undefined);
    expect(await authRef!.requestCoordsRecovery("User@Test.com")).toBe("Sent!");
    expect(localStorage.getItem("knowhereRecoveryEmail")).toBe("user@test.com");

    mockIsEmailLink.mockReturnValueOnce(true);
    mockSignInLink.mockResolvedValueOnce({ user: { getIdToken: async () => "fb-tok" } });
    mockApi.coordsRecoverIdentify.mockResolvedValueOnce({ coords: "AB-1234", hasPasskeys: true });
    const verified = await authRef!.verifyRecoveryLink("https://theknowhere.space/recover");
    expect(verified.coords).toBe("AB-1234");

    mockSignInPopup.mockResolvedValueOnce({ user: { getIdToken: async () => "g-tok" } });
    mockApi.linkGoogle.mockResolvedValueOnce({ ok: true });
    mockApi.unlinkGoogle.mockResolvedValueOnce({ ok: true });
    mockApi.logout.mockResolvedValueOnce({ ok: true });
    mockSignOut.mockResolvedValueOnce(undefined);

    await act(async () => {
      await authRef!.linkGoogleAccount();
      await authRef!.unlinkGoogleAccount();
      await authRef!.logOut();
    });
    expect(authRef?.user).toBeNull();
  });

  it("signs in with Google via Firebase popup and completes Coords recovery", async () => {
    mockSignInPopup.mockResolvedValueOnce({ user: { getIdToken: async () => "g-id-tok" } });
    mockApi.createSession.mockResolvedValueOnce({ ok: true });
    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );
    await waitFor(() => expect(authRef?.loading).toBe(false));

    await act(async () => {
      await authRef!.signInWithGoogle();
      await authRef!.completeCoordsRecovery("XY-1234", true);
    });
    expect(mockSignInPopup).toHaveBeenCalled();
    expect(mockApi.coordsRecoverComplete).toHaveBeenCalledWith("XY-1234", "cur-tok", true);

    // Error paths for passkey & recovery
    mockApi.passkeyLoginOptions.mockResolvedValueOnce({});
    await expect(authRef!.enterWithCoords("AB-1234")).rejects.toThrow("Passkey verification is required.");

    mockApi.passkeyLoginOptions.mockResolvedValueOnce({});
    await expect(authRef!.signInWithPasskey("AB-1234")).rejects.toThrow("No passkey found for these Coords.");

    mockIsEmailLink.mockReturnValueOnce(false);
    await expect(authRef!.verifyRecoveryLink("https://bad.url")).rejects.toThrow("This recovery link is invalid or has expired.");

    // Exercise onAuthStateChanged callback
    mockApi.createSession.mockResolvedValueOnce({ ok: true });
    await act(async () => {
      await authStateCb.fn?.({ getIdToken: async () => "fb-auto-tok" });
    });
    expect(mockApi.createSession).toHaveBeenCalledWith("fb-auto-tok");
  });
});
