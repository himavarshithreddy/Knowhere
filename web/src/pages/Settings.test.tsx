import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Settings } from "./Settings";

const {
  mockApi,
  refreshUserMock,
  addCategoryMock,
  renameCategoryMock,
  reorderCategoriesMock,
  removeCategoryMock,
  refreshDataMock,
  linkGoogleMock,
  unlinkGoogleMock,
  mockCategories,
  mockAuthUser,
} = vi.hoisted(() => ({
  mockApi: {
    getPasskeys: vi.fn(),
    updateRecoveryEmail: vi.fn(),
    addPasskeyOptions: vi.fn(),
    addPasskeyVerify: vi.fn(),
    deletePasskey: vi.fn(),
    exportLibrary: vi.fn(),
    deleteAccount: vi.fn(),
    getVapidPublicKey: vi.fn(),
    subscribePush: vi.fn(),
    unsubscribePush: vi.fn(),
    sendTestPush: vi.fn(),
    triggerDailyPush: vi.fn(),
    resetVault: vi.fn(),
    getInstagramStatus: vi.fn(),
    createInstagramPairing: vi.fn(),
    cancelInstagramPairing: vi.fn(),
    disconnectInstagram: vi.fn(),
    updateInstagramPreferences: vi.fn(),
    getInstagramActivity: vi.fn(),
    retryInstagramActivity: vi.fn(),
  },
  refreshUserMock: vi.fn(),
  addCategoryMock: vi.fn(),
  renameCategoryMock: vi.fn(),
  reorderCategoriesMock: vi.fn(),
  removeCategoryMock: vi.fn(),
  refreshDataMock: vi.fn(),
  linkGoogleMock: vi.fn(),
  unlinkGoogleMock: vi.fn(),
  mockCategories: [
    { id: "general", name: "General", isDefault: true, order: 0 },
    { id: "systems", name: "Systems", isDefault: false, order: 1 },
  ],
  mockAuthUser: {
    value: { uid: "coords_1", displayName: "AB-1234", email: "me@example.com", photoURL: null as string | null, authProvider: "coords", linkedGoogleEmail: null as string | null },
  },
}));

vi.mock("../lib/api", () => ({ api: mockApi }));
vi.mock("@simplewebauthn/browser", () => ({ startRegistration: vi.fn().mockResolvedValue({ id: "pk2" }) }));
vi.mock("../contexts/AuthContext", () => ({
  useAuth: () => ({
    user: mockAuthUser.value,
    refreshUser: refreshUserMock,
    linkGoogleAccount: linkGoogleMock,
    unlinkGoogleAccount: unlinkGoogleMock,
  }),
}));
vi.mock("../contexts/ThemeContext", () => ({
  useTheme: () => ({ theme: "dark", toggleTheme: vi.fn(), setTheme: vi.fn() }),
}));
vi.mock("../contexts/DataContext", () => ({
  useData: () => ({
    profile: { uid: "coords_1", hasVaultPin: true, preferences: { density: "comfortable", view: "grid" } },
    categories: mockCategories,
    resources: [{ id: "r1", categoryId: "general" }],
    addCategory: addCategoryMock,
    renameCategory: renameCategoryMock,
    reorderCategories: reorderCategoriesMock,
    removeCategory: removeCategoryMock,
    refresh: refreshDataMock,
  }),
}));
vi.mock("../components/WorkspaceHeaderMeta", () => ({ WorkspaceHeaderMeta: () => <div /> }));
vi.mock("../components/WorkspaceHeaderActions", () => ({ WorkspaceHeaderActions: () => <div /> }));
vi.mock("../components/SignOutButton", () => ({ SignOutButton: () => <button>Sign out</button> }));
vi.mock("../components/LogoPreviewModal", () => ({ LogoPreviewModal: () => null }));

describe("Settings page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockApi.getPasskeys.mockResolvedValue({
      recoveryEmail: "me@example.com",
      passkeys: [{ credentialId: "pk1", deviceName: "Pixel 8", createdAt: "2026-01-01T00:00:00Z" }],
    });
    mockApi.getInstagramStatus.mockResolvedValue({
      configured: true,
      connected: false,
      instagramHandle: "knowhere.space",
      tokenStatus: "active",
      account: null,
      pendingPairing: null,
      preferences: { autoSave: true, saveReels: true, savePosts: true, defaultCategoryId: null },
    });
    mockApi.getInstagramActivity.mockResolvedValue({ activity: [] });
  });

  it("renders Coords account info, loads passkeys, saves recovery email, and exports library", async () => {
    render(
      <MemoryRouter initialEntries={["/settings"]}>
        <Settings />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText("Pixel 8")).toBeInTheDocument());
    expect(screen.getByText("Coords account")).toBeInTheDocument();

    mockApi.updateRecoveryEmail.mockResolvedValueOnce({ ok: true, recoveryEmail: "updated@example.com" });
    const emailInput = screen.getByDisplayValue("me@example.com");
    fireEvent.change(emailInput, { target: { value: "updated@example.com" } });
    fireEvent.click(screen.getByText("Save email"));
    await waitFor(() => expect(mockApi.updateRecoveryEmail).toHaveBeenCalledWith("updated@example.com"));

    // Export JSON & CSV
    vi.stubGlobal("URL", { createObjectURL: vi.fn(() => "blob:1"), revokeObjectURL: vi.fn() });
    mockApi.exportLibrary.mockResolvedValueOnce({ format: "json", content: "{}" });
    fireEvent.click(screen.getByText("Export JSON"));
    await waitFor(() => expect(mockApi.exportLibrary).toHaveBeenCalledWith("json"));

    mockApi.exportLibrary.mockResolvedValueOnce({ format: "csv", content: "a,b" });
    fireEvent.click(screen.getByText("Export CSV"));
    await waitFor(() => expect(mockApi.exportLibrary).toHaveBeenCalledWith("csv"));
    vi.unstubAllGlobals();
  });

  it("handles passkey add, Google connect, cluster creation, and test push diagnostics", async () => {
    mockApi.addPasskeyOptions.mockResolvedValueOnce({ challengeId: "ch1", options: {} });
    mockApi.addPasskeyVerify.mockResolvedValueOnce({
      ok: true,
      passkey: { credentialId: "pk2", deviceName: "Web Browser", createdAt: "2026-01-02T00:00:00Z" },
    });
    addCategoryMock.mockResolvedValueOnce("cat-new");
    mockApi.sendTestPush = vi.fn().mockResolvedValueOnce({ ok: true, sentCount: 1, failCount: 0 });

    render(
      <MemoryRouter initialEntries={["/settings"]}>
        <Settings />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText("Pixel 8")).toBeInTheDocument());

    fireEvent.click(screen.getByText("Add passkey on this device"));
    await waitFor(() => expect(screen.getByText("Web Browser")).toBeInTheDocument());

    fireEvent.change(screen.getByPlaceholderText("New cluster name"), { target: { value: "Systems" } });
    fireEvent.click(screen.getByText("Create"));
    await waitFor(() => expect(addCategoryMock).toHaveBeenCalledWith("Systems"));

    fireEvent.click(screen.getByText("Send Test Notification"));
    await waitFor(() => expect(screen.getByText(/Test notification sent!/)).toBeInTheDocument());

    fireEvent.click(screen.getByText("Delete account"));
    expect(screen.getByText("Delete Account")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Cancel"));
  });

  it("removes passkey, connects Google, renames/reorders/deletes cluster, resets vault, and triggers daily push", async () => {
    mockApi.getPasskeys.mockResolvedValueOnce({
      recoveryEmail: "me@example.com",
      passkeys: [
        { credentialId: "pk1", deviceName: "Pixel 8", createdAt: "2026-01-01T00:00:00Z" },
        { credentialId: "pk2", deviceName: "MacBook", createdAt: "2026-01-02T00:00:00Z" },
      ],
    });
    mockApi.deletePasskey.mockResolvedValueOnce({ ok: true });
    linkGoogleMock.mockResolvedValueOnce(undefined);
    mockApi.resetVault.mockResolvedValueOnce({ ok: true });
    mockApi.triggerDailyPush.mockResolvedValueOnce({ ok: true, sentCount: 1, failCount: 0 });

    render(
      <MemoryRouter initialEntries={["/settings"]}>
        <Settings />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText("MacBook")).toBeInTheDocument());

    // Remove second passkey
    const removeButtons = screen.getAllByText("Remove");
    fireEvent.click(removeButtons[0]);
    await waitFor(() => expect(mockApi.deletePasskey).toHaveBeenCalledWith("pk1"));

    // Connect Google
    fireEvent.click(screen.getByText("Connect Google"));
    await waitFor(() => expect(linkGoogleMock).toHaveBeenCalled());

    // Rename, reorder, and delete non-default cluster
    const sysInput = screen.getByDisplayValue("Systems");
    fireEvent.change(sysInput, { target: { value: "Distributed Systems" } });
    fireEvent.blur(sysInput);
    expect(renameCategoryMock).toHaveBeenCalledWith("systems", "Distributed Systems");

    const upButtons = screen.getAllByText("↑");
    fireEvent.click(upButtons[1]);
    expect(reorderCategoriesMock).toHaveBeenCalled();

    fireEvent.click(screen.getByLabelText("Delete Systems"));
    fireEvent.click(screen.getByText("Delete cluster"));
    await waitFor(() => expect(removeCategoryMock).toHaveBeenCalledWith("systems", "general"));

    // Reset Vault PIN
    fireEvent.click(screen.getByText("Reset PIN"));
    fireEvent.click(screen.getByText("Reset Vault"));
    await waitFor(() => expect(mockApi.resetVault).toHaveBeenCalled());

    // Logo preview open
    fireEvent.click(screen.getByText("Preview logo"));

    // Bell icon click when pushDisabled warns
    const bellSvg = document.querySelector(".settings-heading svg.lucide-bell-ring");
    if (bellSvg) fireEvent.click(bellSvg);

    // Confirm Delete Account
    fireEvent.click(screen.getByText("Delete account"));
    mockApi.deleteAccount.mockResolvedValueOnce({ ok: true });
    const confirmDelBtns = screen.getAllByRole("button", { name: "Delete account" });
    fireEvent.click(confirmDelBtns[confirmDelBtns.length - 1]);
    await waitFor(() => expect(mockApi.deleteAccount).toHaveBeenCalled());
  });

  it("enables and disables web push notifications and triggers daily push", async () => {
    const mockSub = { endpoint: "https://push.test/ep", unsubscribe: vi.fn().mockResolvedValue(true) };
    const pushManager = {
      getSubscription: vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(mockSub),
      subscribe: vi.fn().mockResolvedValue(mockSub),
    };
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: {
        ready: Promise.resolve({ pushManager }),
        getRegistration: vi.fn().mockResolvedValue({ pushManager }),
      },
    });
    vi.stubGlobal("PushManager", class {});
    vi.stubGlobal("Notification", { requestPermission: vi.fn().mockResolvedValue("granted") });

    mockApi.getVapidPublicKey.mockResolvedValueOnce({ publicKey: "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8" });
    mockApi.subscribePush.mockResolvedValueOnce({ ok: true });
    mockApi.unsubscribePush.mockResolvedValueOnce({ ok: true });
    mockApi.triggerDailyPush.mockResolvedValueOnce({ ok: true, sentCount: 1, failCount: 0 });

    render(
      <MemoryRouter initialEntries={["/settings"]}>
        <Settings />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole("button", { name: "Enable" }));
    await waitFor(() => expect(screen.getByText("Notifications enabled!")).toBeInTheDocument());

    // Trigger daily push via bell icon while enabled
    const bellSvg = document.querySelector(".settings-heading svg.lucide-bell-ring");
    if (bellSvg) fireEvent.click(bellSvg);
    await waitFor(() => expect(screen.getByText(/AI Notification sent!/)).toBeInTheDocument());

    // Disable push
    fireEvent.click(screen.getByRole("button", { name: "Disable" }));
    await waitFor(() => expect(screen.getByText("Notifications disabled.")).toBeInTheDocument());
  });

  it("handles API errors gracefully in recovery email, passkey, push diagnostics, and export", async () => {
    mockApi.updateRecoveryEmail.mockRejectedValueOnce(new Error("Email taken"));
    mockApi.addPasskeyOptions.mockRejectedValueOnce(new Error("Passkey blocked"));
    mockApi.sendTestPush.mockRejectedValueOnce(new Error("Push err"));
    mockApi.exportLibrary.mockRejectedValueOnce(new Error("Export err"));

    render(
      <MemoryRouter initialEntries={["/settings"]}>
        <Settings />
      </MemoryRouter>
    );
    await waitFor(() => expect(screen.getByText("Pixel 8")).toBeInTheDocument());

    fireEvent.change(screen.getByDisplayValue("me@example.com"), { target: { value: "bad@example.com" } });
    fireEvent.click(screen.getByText("Save email"));
    await waitFor(() => expect(screen.getByText("Email taken")).toBeInTheDocument());

    fireEvent.click(screen.getByText("Add passkey on this device"));
    await waitFor(() => expect(screen.getByText("Passkey blocked")).toBeInTheDocument());

    fireEvent.click(screen.getByText("Send Test Notification"));
    await waitFor(() => expect(screen.getByText(/Error: Push err/)).toBeInTheDocument());

    fireEvent.click(screen.getByText("Export JSON"));
    await waitFor(() => expect(screen.getByText("Export err")).toBeInTheDocument());
  });

  it("handles linked Google disconnect, Archive/Trash navigation, and Google-verified account view", async () => {
    mockAuthUser.value = {
      uid: "coords_1",
      displayName: "AB-1234",
      email: "",
      photoURL: null,
      authProvider: "coords",
      linkedGoogleEmail: "linked@example.com",
    };
    unlinkGoogleMock.mockResolvedValueOnce(undefined);
    const { rerender } = render(
      <MemoryRouter initialEntries={["/settings"]}>
        <Settings />
      </MemoryRouter>
    );
    await waitFor(() => expect(screen.getByText("Connected: linked@example.com")).toBeInTheDocument());
    fireEvent.click(screen.getByText("Disconnect"));
    await waitFor(() => expect(unlinkGoogleMock).toHaveBeenCalled());

    fireEvent.click(screen.getByText("Open Archive"));
    fireEvent.click(screen.getByText("Open Trash"));

    mockAuthUser.value = {
      uid: "g_1",
      displayName: "Alex",
      email: "alex@example.com",
      photoURL: "https://example.com/a.png",
      authProvider: "google",
      linkedGoogleEmail: null,
    };
    rerender(
      <MemoryRouter initialEntries={["/settings"]}>
        <Settings />
      </MemoryRouter>
    );
    expect(screen.getByText("Google verified")).toBeInTheDocument();
    mockAuthUser.value = { uid: "coords_1", displayName: "AB-1234", email: "me@example.com", photoURL: null, authProvider: "coords", linkedGoogleEmail: null };
  });

  it("handles Instagram pairing code generation, cancellation, connected view, and disconnection", async () => {
    mockApi.createInstagramPairing.mockResolvedValueOnce({
      code: "KH-ABCD2345",
      expiresAt: new Date(Date.now() + 600_000).toISOString(),
      ttlSeconds: 600,
      instagramHandle: "knowhere.space",
    });
    mockApi.getInstagramStatus
      .mockResolvedValueOnce({
        configured: true,
        connected: false,
        instagramHandle: "knowhere.space",
        tokenStatus: "active",
        account: null,
        pendingPairing: null,
        preferences: { autoSave: true, saveReels: true, savePosts: true, defaultCategoryId: null },
      })
      .mockResolvedValueOnce({
        configured: true,
        connected: false,
        instagramHandle: "knowhere.space",
        tokenStatus: "active",
        account: null,
        pendingPairing: { expiresAt: new Date(Date.now() + 600_000).toISOString(), createdAt: new Date().toISOString() },
        preferences: { autoSave: true, saveReels: true, savePosts: true, defaultCategoryId: null },
      })
      .mockResolvedValueOnce({
        configured: true,
        connected: true,
        instagramHandle: "knowhere.space",
        tokenStatus: "active",
        account: {
          igsid: "ig-1",
          username: "siddu_ig",
          displayName: "Siddu",
          profilePicUrl: null,
          linkedAt: "2026-01-01T00:00:00Z",
          lastInteractionAt: null,
        },
        pendingPairing: null,
        preferences: { autoSave: true, saveReels: true, savePosts: true, defaultCategoryId: null },
      })
      .mockResolvedValueOnce({
        configured: true,
        connected: false,
        instagramHandle: "knowhere.space",
        tokenStatus: "active",
        account: null,
        pendingPairing: null,
        preferences: { autoSave: true, saveReels: true, savePosts: true, defaultCategoryId: null },
      });

    render(
      <MemoryRouter initialEntries={["/settings"]}>
        <Settings />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText("Connect Instagram")).toBeInTheDocument());
    fireEvent.click(screen.getByText("Connect Instagram"));
    await waitFor(() => expect(screen.getByText("KH-ABCD2345")).toBeInTheDocument());

    fireEvent.click(screen.getByText("Check status"));
    await waitFor(() => expect(screen.getByText("@siddu_ig")).toBeInTheDocument());

    mockApi.disconnectInstagram.mockResolvedValueOnce({ ok: true, disconnected: true });
    fireEvent.click(screen.getByRole("button", { name: /Disconnect/i }));
    expect(screen.getByText("Disconnect Instagram")).toBeInTheDocument();
    const confirmBtns = screen.getAllByRole("button", { name: "Disconnect" });
    fireEvent.click(confirmBtns[confirmBtns.length - 1]);
    await waitFor(() => expect(mockApi.disconnectInstagram).toHaveBeenCalled());
  });

  it("updates Instagram preferences and retries failed activity items", async () => {
    mockApi.getInstagramStatus.mockResolvedValueOnce({
      configured: true,
      connected: true,
      instagramHandle: "knowhere.space",
      tokenStatus: "active",
      account: {
        igsid: "ig-1",
        username: "siddu_ig",
        displayName: "Siddu",
        profilePicUrl: null,
        linkedAt: "2026-01-01T00:00:00Z",
        lastInteractionAt: null,
      },
      pendingPairing: null,
      preferences: { autoSave: true, saveReels: true, savePosts: true, defaultCategoryId: null },
    });
    mockApi.getInstagramActivity.mockResolvedValueOnce({
      activity: [
        {
          id: "ev-1",
          mid: "mid-1",
          classification: "reel",
          status: "failed",
          title: "Broken Reel",
          mediaId: "999",
          resourceId: null,
          error: "Network timeout",
          replyStatus: "sent",
          canRetry: true,
          receivedAt: "2026-01-01T00:00:00Z",
          processedAt: null,
        },
        {
          id: "ev-2",
          mid: "mid-2",
          classification: "post",
          status: "saved",
          title: "Saved Post",
          mediaId: "888",
          resourceId: "res-888",
          error: null,
          replyStatus: "sent",
          canRetry: false,
          receivedAt: "2026-01-01T01:00:00Z",
          processedAt: "2026-01-01T01:00:01Z",
        },
      ],
    });
    mockApi.updateInstagramPreferences.mockResolvedValueOnce({
      autoSave: true,
      saveReels: false,
      savePosts: true,
      defaultCategoryId: null,
    });
    mockApi.retryInstagramActivity.mockResolvedValueOnce({ ok: true, status: "queued" });

    render(
      <MemoryRouter initialEntries={["/settings"]}>
        <Settings />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText("@siddu_ig")).toBeInTheDocument());
    await waitFor(() => expect(screen.getByText("Broken Reel")).toBeInTheDocument());

    fireEvent.click(screen.getByLabelText("Save Instagram Reels"));
    await waitFor(() => expect(mockApi.updateInstagramPreferences).toHaveBeenCalledWith({ saveReels: false }));

    fireEvent.click(screen.getByRole("button", { name: /Retry/i }));
    await waitFor(() => expect(mockApi.retryInstagramActivity).toHaveBeenCalledWith("ev-1"));
  });
});
