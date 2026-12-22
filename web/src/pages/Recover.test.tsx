import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Recover } from "./Recover";

const mockVerifyRecoveryLink = vi.fn();
const mockCompleteCoordsRecovery = vi.fn();

vi.mock("../contexts/AuthContext", () => ({
  useAuth: () => ({
    verifyRecoveryLink: mockVerifyRecoveryLink,
    completeCoordsRecovery: mockCompleteCoordsRecovery,
  }),
}));

vi.mock("../lib/firebase", () => ({ auth: {} }));
vi.mock("firebase/auth", () => ({
  isSignInWithEmailLink: () => true,
}));
vi.mock("../hooks/usePageSeo", () => ({ usePageSeo: () => {} }));
vi.mock("../components/EnterPageChrome", () => ({
  EnterPageChrome: ({ children }: any) => <div>{children}</div>,
}));
vi.mock("../components/BrandMark", () => ({ BrandMark: () => <span>KW</span> }));

describe("Recover Page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.setItem("knowhereRecoveryEmail", "user@example.com");
    mockVerifyRecoveryLink.mockResolvedValue({
      email: "user@example.com",
      coords: "AB-1234",
      hasPasskeys: true,
    });
    mockCompleteCoordsRecovery.mockResolvedValue(undefined);
  });

  it("displays existing Coords with Is this yours? and revokePasskeys unchecked by default", async () => {
    render(
      <MemoryRouter>
        <Recover />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("AB-1234")).toBeInTheDocument();
    });
    expect(screen.getByText("Is this yours?")).toBeInTheDocument();

    const checkbox = screen.getByRole("checkbox") as HTMLInputElement;
    expect(checkbox.checked).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: /Yes, that's mine/i }));
    await waitFor(() => {
      expect(mockCompleteCoordsRecovery).toHaveBeenCalledWith(undefined, false);
    });
  });

  it("passes revokePasskeys: true when user checks the revoke checkbox", async () => {
    render(
      <MemoryRouter>
        <Recover />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("AB-1234")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: /Yes, that's mine/i }));

    await waitFor(() => {
      expect(mockCompleteCoordsRecovery).toHaveBeenCalledWith(undefined, true);
    });
  });

  it("prompts for email when localStorage is empty and supports choosing new Coords", async () => {
    window.localStorage.removeItem("knowhereRecoveryEmail");
    render(
      <MemoryRouter>
        <Recover />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByPlaceholderText(/you@example\.com/i)).toBeInTheDocument());
    fireEvent.change(screen.getByPlaceholderText(/you@example\.com/i), { target: { value: "user@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));

    await waitFor(() => expect(screen.getByText("AB-1234")).toBeInTheDocument());
    expect(screen.getByText("Is this yours?")).toBeInTheDocument();
  });

  it("shows error when verifyRecoveryLink fails", async () => {
    window.localStorage.setItem("knowhereRecoveryEmail", "bad@example.com");
    mockVerifyRecoveryLink.mockRejectedValueOnce(new Error("Expired link"));
    render(
      <MemoryRouter>
        <Recover />
      </MemoryRouter>
    );
    await waitFor(() => expect(screen.getByText("Expired link")).toBeInTheDocument());
  });

  it("shows error when confirming email fails", async () => {
    window.localStorage.removeItem("knowhereRecoveryEmail");
    mockVerifyRecoveryLink.mockRejectedValueOnce(new Error("Email mismatch"));
    render(
      <MemoryRouter>
        <Recover />
      </MemoryRouter>
    );
    const inp = await screen.findByPlaceholderText(/you@example\.com/i);
    fireEvent.change(inp, { target: { value: "wrong@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    await waitFor(() => expect(screen.getByText("Email mismatch")).toBeInTheDocument());
  });
});
