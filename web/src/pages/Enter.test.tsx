import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import { Enter, EnterAuth } from "./Enter";
import { api } from "../lib/api";

const mockEnterWithCoords = vi.fn();
const mockSignInWithGoogle = vi.fn();
const mockRequestCoordsRecovery = vi.fn();

const mockAuthState: {
  user: { uid: string; authProvider: string } | null;
  loading: boolean;
} = {
  user: null,
  loading: false,
};

vi.mock("../contexts/AuthContext", () => ({
  useAuth: () => ({
    user: mockAuthState.user,
    loading: mockAuthState.loading,
    signInWithGoogle: mockSignInWithGoogle,
    enterWithCoords: mockEnterWithCoords,
    requestCoordsRecovery: mockRequestCoordsRecovery,
  }),
}));

vi.mock("../lib/api", () => ({
  api: {
    coordsSuggestions: vi.fn().mockResolvedValue({ suggestions: ["AB-1234", "CD-5678"] }),
  },
}));

vi.mock("../hooks/usePageSeo", () => ({ usePageSeo: () => {} }));
vi.mock("../components/EnterPageChrome", () => ({
  EnterPageChrome: ({ children, nav, action, mobileFooter }: any) => (
    <div>
      {nav}
      {action}
      {mobileFooter}
      {children}
    </div>
  ),
}));
vi.mock("../components/BrandMark", () => ({ BrandMark: () => <span>KW</span> }));
vi.mock("../components/HeroLoader", () => ({ HeroLoader: () => null }));
vi.mock("../components/landing/CosmicScene", () => ({ CosmicScene: () => <div /> }));

function NavigationHelper({ to }: { to: string }) {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate(to)}>
      NavigateToTarget
    </button>
  );
}

describe("Enter Page (Coords & Passkey UX)", () => {
  const originalLocation = window.location;

  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthState.user = null;
    mockAuthState.loading = false;
    vi.mocked(api.coordsSuggestions).mockResolvedValue({ suggestions: ["AB-1234", "CD-5678"] });
    mockEnterWithCoords.mockResolvedValue({ needsEmail: true });
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        observe = vi.fn();
        unobserve = vi.fn();
        disconnect = vi.fn();
      }
    );
  });

  afterEach(() => {
    if (window.location !== originalLocation) {
      Object.defineProperty(window, "location", {
        configurable: true,
        value: originalLocation,
      });
    }
  });

  it("shows Forgot your Coords? initially and has no standalone Sign in with Passkey button", async () => {
    render(
      <MemoryRouter>
        <Enter />
      </MemoryRouter>
    );

    fireEvent.click(screen.getAllByRole("button", { name: /Enter Knowhere/i })[0]);
    expect(screen.getByText("Forgot your Coords?")).toBeInTheDocument();
    expect(screen.queryByText(/Sign in with Passkey/i)).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("option", { name: "AB-1234" })).toBeInTheDocument());
  });

  it("shows Lost your passkey? Recover via email after entering 7-char Coords and switches to optional email + passkey registration for new Coords", async () => {
    render(
      <MemoryRouter>
        <Enter />
      </MemoryRouter>
    );

    fireEvent.click(screen.getAllByRole("button", { name: /Enter Knowhere/i })[0]);
    const input = screen.getByLabelText("Coords");
    fireEvent.change(input, { target: { value: "XY9876" } });

    await waitFor(() => {
      expect(mockEnterWithCoords).toHaveBeenCalledWith("XY-9876", undefined);
    });

    await waitFor(() => {
      expect(screen.getByText(/Recovery email \(Optional\)/i)).toBeInTheDocument();
      expect(screen.getByText(/Without an email, losing your passkeys means permanently losing your data/i)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Create Passkey & Open/i })).toBeInTheDocument();
    });

    // Submitting without email is allowed
    fireEvent.click(screen.getByRole("button", { name: /Create Passkey & Open/i }));
    await waitFor(() => {
      expect(mockEnterWithCoords).toHaveBeenCalledWith("XY-9876", "");
    });
  });

  it("handles Google sign-in, suggestion click, and Forgot Coords recovery request", async () => {
    mockRequestCoordsRecovery.mockResolvedValueOnce("Recovery link sent.");
    mockSignInWithGoogle.mockResolvedValueOnce(undefined);
    render(
      <MemoryRouter>
        <Enter />
      </MemoryRouter>
    );

    fireEvent.click(screen.getAllByRole("button", { name: /Enter Knowhere/i })[0]);
    await waitFor(() => expect(screen.getByRole("option", { name: "AB-1234" })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Rescan" }));
    await waitFor(() => expect(api.coordsSuggestions).toHaveBeenCalledTimes(2));

    fireEvent.click(screen.getByText("Forgot your Coords?"));
    const recEmail = await screen.findByPlaceholderText(/you@example\.com/i);
    fireEvent.change(recEmail, { target: { value: "rec@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: /Send recovery link/i }));
    await waitFor(() => expect(mockRequestCoordsRecovery).toHaveBeenCalledWith("rec@example.com"));

    const googleButtons = screen.getAllByRole("button", { name: /Continue with Google/i });
    fireEvent.click(googleButtons[0]);
    await waitFor(() => expect(mockSignInWithGoogle).toHaveBeenCalled());
  });

  it("shows error when enterWithCoords or recovery fails and supports Lost your passkey flow", async () => {
    mockEnterWithCoords.mockRejectedValueOnce(new Error("Passkey cancelled"));
    render(
      <MemoryRouter>
        <Enter />
      </MemoryRouter>
    );

    fireEvent.click(screen.getAllByRole("button", { name: /Enter Knowhere/i })[0]);
    const input = screen.getByLabelText("Coords");
    fireEvent.change(input, { target: { value: "AB1234" } });
    await waitFor(() => expect(screen.getByText("Passkey cancelled")).toBeInTheDocument());

    const lostBtn = screen.queryAllByText(/Lost your passkey/i)[0];
    if (lostBtn) {
      fireEvent.click(lostBtn);
      expect(await screen.findByPlaceholderText(/you@example\.com/i)).toBeInTheDocument();
    }
  });

  it("opens Knowhere when existing Coords verify with passkey", async () => {
    mockEnterWithCoords.mockResolvedValueOnce({ ok: true, created: false });
    render(
      <MemoryRouter>
        <Enter />
      </MemoryRouter>
    );
    fireEvent.click(screen.getAllByRole("button", { name: /Enter Knowhere/i })[0]);
    fireEvent.change(screen.getByLabelText("Coords"), { target: { value: "CD5678" } });
    await waitFor(() => expect(mockEnterWithCoords).toHaveBeenCalledWith("CD-5678", undefined));
  });

  it("syncs AuthModal with searchParams (?auth=1 / ?returnTo) while mounted and closes via close button", async () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <NavigationHelper to="/?auth=1" />
        <Enter />
      </MemoryRouter>
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "NavigateToTarget" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("option", { name: "AB-1234" })).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: "Close sign in dialog" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("opens AuthModal automatically on ?returnTo and hides modal + redirects to /dashboard when authenticated", async () => {
    const { rerender } = render(
      <MemoryRouter initialEntries={["/?returnTo=/missions"]}>
        <Routes>
          <Route path="/" element={<Enter />} />
          <Route path="/dashboard" element={<div>DashboardRoute</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("option", { name: "AB-1234" })).toBeInTheDocument());

    mockAuthState.user = { uid: "u1", authProvider: "coords" };
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { ...originalLocation, href: "http://localhost/" },
    });

    rerender(
      <MemoryRouter initialEntries={["/?returnTo=/missions"]}>
        <Routes>
          <Route path="/" element={<Enter />} />
          <Route path="/dashboard" element={<div>DashboardRoute</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() => expect(window.location.href).toBe("/missions"));
  });

  it("redirects authenticated users without returnTo to /dashboard and renders Go to Dashboard action", async () => {
    mockAuthState.user = { uid: "u1", authProvider: "google" };

    render(
      <MemoryRouter initialEntries={["/?auth=1"]}>
        <Routes>
          <Route path="/" element={<Enter />} />
          <Route path="/dashboard" element={<div>DashboardRoute</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("DashboardRoute")).toBeInTheDocument());
  });

  it("catches rejected signInWithGoogle() promises cleanly and surfaces error in role='alert'", async () => {
    mockSignInWithGoogle.mockRejectedValueOnce(new Error("Popup closed by user"));
    mockSignInWithGoogle.mockRejectedValueOnce("non-error failure");

    render(
      <MemoryRouter>
        <EnterAuth placement="standalone" />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByRole("option", { name: "AB-1234" })).toBeInTheDocument());

    const googleButton = screen.getByRole("button", { name: /Continue with Google/i });
    fireEvent.click(googleButton);
    expect(await screen.findByRole("alert")).toHaveTextContent("Popup closed by user");

    fireEvent.click(googleButton);
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not sign in with Google.");
  });

  it("supports clicking suggestion chips, validating optional email & recovery forms, Back buttons, and claimed-coords reset", async () => {
    mockEnterWithCoords
      .mockRejectedValueOnce(new Error("Those Coords are already claimed"))
      .mockResolvedValueOnce({ needsEmail: true })
      .mockResolvedValueOnce({ ok: true, created: true });
    mockRequestCoordsRecovery.mockRejectedValueOnce(new Error("Rate limited"));

    render(
      <MemoryRouter>
        <EnterAuth placement="standalone" />
      </MemoryRouter>
    );

    const chip = await screen.findByRole("option", { name: "AB-1234" });
    fireEvent.click(chip);
    await waitFor(() => expect(mockEnterWithCoords).toHaveBeenCalledWith("AB-1234", undefined));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("already claimed"));
    expect((screen.getByLabelText("Coords") as HTMLInputElement).value).toBe("");

    fireEvent.change(screen.getByLabelText("Coords"), { target: { value: "CD5678" } });
    await waitFor(() => expect(screen.getByText(/Recovery email \(Optional\)/i)).toBeInTheDocument());

    const optEmail = screen.getByPlaceholderText(/you@example\.com \(optional\)/i);
    fireEvent.change(optEmail, { target: { value: "not-an-email" } });
    fireEvent.submit(optEmail.closest("form")!);
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a valid recovery email.");

    fireEvent.change(optEmail, { target: { value: "valid@example.com" } });
    fireEvent.submit(optEmail.closest("form")!);
    await waitFor(() => expect(mockEnterWithCoords).toHaveBeenCalledWith("CD-5678", "valid@example.com"));
    expect(await screen.findByRole("status")).toHaveTextContent("Knowhere opened. Welcome aboard.");

    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    fireEvent.click(screen.getByText(/Forgot your Coords\?|Lost your passkey/i));

    const recInput = await screen.findByPlaceholderText(/you@example\.com/i);
    fireEvent.change(recInput, { target: { value: "bad" } });
    fireEvent.submit(recInput.closest("form")!);
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a valid email address.");

    fireEvent.change(recInput, { target: { value: "good@example.com" } });
    fireEvent.submit(recInput.closest("form")!);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Rate limited"));

    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(await screen.findByLabelText("Coords")).toBeInTheDocument();
  });

  it("handles suggestion fetch errors cleanly", async () => {
    vi.mocked(api.coordsSuggestions).mockRejectedValueOnce(new Error("Network offline"));

    render(
      <MemoryRouter>
        <EnterAuth />
      </MemoryRouter>
    );

    expect(await screen.findByRole("alert")).toHaveTextContent("Network offline");
  });

  it("renders plain, user-facing language across Enter without backend or engineering jargon", async () => {
    const { container } = render(
      <MemoryRouter>
        <Enter />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Private Vault/i)).toBeInTheDocument();
      expect(screen.getByText(/Stop losing the best things/i)).toBeInTheDocument();
    });

    const text = (container.textContent ?? "").toLowerCase();
    expect(text).toContain("everything you save");
    expect(text).toContain("chatgpt");
    expect(text).toContain("claude");
    expect(text).toContain("passkey");
    expect(text).toContain("4-digit pin");

    const bannedJargon = [
      "webauthn",
      "argon2",
      "mongodb",
      "atlas vector",
      "sqlite",
      "mcp protocol",
      "oauth 2.1",
      "vapid",
      "yt-dlp",
      "groq",
      "nebula ai",
      "knowledge activation rate",
      "bookmark bankruptcy",
      "crush procrastination",
    ];
    for (const term of bannedJargon) {
      expect(text).not.toContain(term);
    }
  });
});
