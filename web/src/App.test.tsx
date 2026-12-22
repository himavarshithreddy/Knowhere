import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import App from "./App";

const { mockUser, addToastMock } = vi.hoisted(() => ({
  mockUser: { value: null as any },
  addToastMock: vi.fn(),
}));

vi.mock("virtual:pwa-register", () => ({
  registerSW: vi.fn(() => vi.fn()),
}));
vi.mock("./contexts/AuthContext", () => ({
  AuthProvider: ({ children }: any) => children,
  useAuth: () => ({ user: mockUser.value, loading: false }),
}));
vi.mock("./contexts/DataContext", () => ({
  DataProvider: ({ children }: any) => children,
  useData: () => ({ categories: [], resources: [], profile: { uid: "coords_99", onboardingComplete: true }, loading: false }),
}));
vi.mock("./contexts/ToastContext", () => ({
  useToast: () => ({ addToast: addToastMock }),
}));
vi.mock("./lib/api", () => ({
  api: {
    updateProfile: vi.fn().mockResolvedValue({}),
    addPasskeyOptions: vi.fn(),
    addPasskeyVerify: vi.fn(),
  },
}));
vi.mock("./components/WorkspaceAmbient", () => ({ WorkspaceAmbient: () => null }));
vi.mock("./components/CustomCursor", () => ({ CustomCursor: () => null }));
vi.mock("./components/Sidebar", () => ({ Sidebar: () => <nav>SidebarStub</nav> }));
vi.mock("./pages/Enter", () => ({ Enter: () => <div>EnterPageStub</div> }));
vi.mock("./pages/Dashboard", () => ({ Dashboard: () => <div>DashboardPageStub</div> }));
vi.mock("./pages/Missions", () => ({ Missions: () => <div>MissionsPageStub</div> }));
vi.mock("./pages/Library", () => ({ Library: ({ mode = "library" }: any) => <div>Library:{mode}</div> }));
vi.mock("./pages/Settings", () => ({ Settings: () => <div>SettingsPageStub</div> }));
vi.mock("./pages/Recover", () => ({ Recover: () => <div>RecoverPageStub</div> }));

describe("App router & security nudges", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    window.history.pushState({}, "", "/");
  });

  it("renders EnterPage for unauthenticated guest on /", async () => {
    mockUser.value = null;
    render(<App />);
    await waitFor(() => expect(screen.getByText("EnterPageStub")).toBeInTheDocument());
  });

  it("renders workspace, triggers 15-day recovery email nudge for emailless Coords user, and routes /dashboard", async () => {
    mockUser.value = { uid: "coords_99", authProvider: "coords", email: "" };
    window.history.pushState({}, "", "/dashboard");
    render(<App />);

    await waitFor(() => expect(screen.getByText("DashboardPageStub")).toBeInTheDocument(), { timeout: 4000 });
    expect(addToastMock).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining("Add a recovery email in Settings"),
        secondaryAction: expect.objectContaining({ label: "Don't remind again" }),
      })
    );
    const toastArg = addToastMock.mock.calls[0][0];
    toastArg.action?.onClick();
    toastArg.secondaryAction?.onClick();
  });

  it("redirects guest from /dashboard to / and logged-in user from / to /dashboard", async () => {
    mockUser.value = null;
    window.history.pushState({}, "", "/dashboard");
    const { unmount } = render(<App />);
    await waitFor(() => expect(screen.getByText("EnterPageStub")).toBeInTheDocument());
    unmount();

    mockUser.value = { uid: "u-g", authProvider: "google", email: "g@example.com" };
    window.history.pushState({}, "", "/welcome");
    const u2 = render(<App />);
    await waitFor(() => expect(screen.getByText("DashboardPageStub")).toBeInTheDocument());
    u2.unmount();

    mockUser.value = null;
    window.history.pushState({}, "", "/login?next=1");
    render(<App />);
    await waitFor(() => expect(screen.getByText("EnterPageStub")).toBeInTheDocument());
  });
});
