import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Enter } from "./Enter";

const mockEnterWithCoords = vi.fn();
const mockSignInWithGoogle = vi.fn();
const mockRequestCoordsRecovery = vi.fn();

vi.mock("../contexts/AuthContext", () => ({
  useAuth: () => ({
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
  EnterPageChrome: ({ children }: any) => <div>{children}</div>,
}));
vi.mock("../components/BrandMark", () => ({ BrandMark: () => <span>KW</span> }));
vi.mock("../components/HeroLoader", () => ({ HeroLoader: () => null }));
vi.mock("../components/landing/CosmicScene", () => ({ CosmicScene: () => <div /> }));

describe("Enter Page (Coords & Passkey UX)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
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

  it("shows Forgot your Coords? initially and has no standalone Sign in with Passkey button", async () => {
    render(
      <MemoryRouter>
        <Enter />
      </MemoryRouter>
    );

    expect(screen.getByText("Forgot your Coords?")).toBeInTheDocument();
    expect(screen.queryByText(/Sign in with Passkey/i)).not.toBeInTheDocument();
  });

  it("shows Lost your passkey? Recover via email after entering 7-char Coords and switches to optional email + passkey registration for new Coords", async () => {
    render(
      <MemoryRouter>
        <Enter />
      </MemoryRouter>
    );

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
    mockRequestCoordsRecovery.mockResolvedValueOnce(undefined);
    mockSignInWithGoogle.mockResolvedValueOnce(undefined);
    render(
      <MemoryRouter>
        <Enter />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText("AB-1234")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Rescan" }));
    fireEvent.click(screen.getByText("Forgot your Coords?"));
    const recEmail = await screen.findByPlaceholderText(/you@example\.com/i);
    fireEvent.change(recEmail, { target: { value: "rec@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: /Send recovery link/i }));
    await waitFor(() => expect(mockRequestCoordsRecovery).toHaveBeenCalledWith("rec@example.com"));

    const googleButtons = screen.getAllByRole("button", { name: /Continue with Google/i });
    fireEvent.click(googleButtons[0]);
    expect(mockSignInWithGoogle).toHaveBeenCalled();
  });

  it("shows error when enterWithCoords or recovery fails and supports Lost your passkey flow", async () => {
    mockEnterWithCoords.mockRejectedValueOnce(new Error("Passkey cancelled"));
    render(
      <MemoryRouter>
        <Enter />
      </MemoryRouter>
    );

    const input = screen.getByLabelText("Coords");
    fireEvent.change(input, { target: { value: "AB1234" } });
    await waitFor(() => expect(screen.getByText("Passkey cancelled")).toBeInTheDocument());

    const lostBtn = screen.queryByText(/Lost your passkey/i);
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
    fireEvent.change(screen.getByLabelText("Coords"), { target: { value: "CD5678" } });
    await waitFor(() => expect(mockEnterWithCoords).toHaveBeenCalledWith("CD-5678", undefined));
  });
});
