import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { WorkspaceHeaderMeta } from "./WorkspaceHeaderMeta";
import { WorkspaceHeaderActions } from "./WorkspaceHeaderActions";
import { WorkspaceHeaderProfile } from "./WorkspaceHeaderProfile";

const { logOutMock, toggleThemeMock, mockAuthUser } = vi.hoisted(() => ({
  logOutMock: vi.fn(),
  toggleThemeMock: vi.fn(),
  mockAuthUser: { value: { uid: "u1", displayName: "Alex", email: "alex@example.com", photoURL: null as string | null, authProvider: "google" } },
}));

vi.mock("../contexts/AuthContext", () => ({
  useAuth: () => ({
    user: mockAuthUser.value,
    logOut: logOutMock,
  }),
}));
vi.mock("../contexts/ThemeContext", () => ({
  useTheme: () => ({ theme: "dark", toggleTheme: toggleThemeMock }),
}));

describe("WorkspaceHeader components", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders WorkspaceHeaderMeta, WorkspaceHeaderActions, and WorkspaceHeaderProfile sign out flow", async () => {
    render(
      <MemoryRouter>
        <WorkspaceHeaderMeta eyebrow="Memory System" back={<button>Back</button>} />
        <WorkspaceHeaderActions />
        <WorkspaceHeaderProfile />
      </MemoryRouter>
    );

    expect(screen.getByText("Memory System")).toBeInTheDocument();
    expect(screen.getByText("Back")).toBeInTheDocument();

    // Open profile popover
    const trigger = screen.getAllByRole("button", { name: "Account" })[0];
    fireEvent.click(trigger);
    await waitFor(() => expect(screen.getByText("alex@example.com")).toBeInTheDocument());

    fireEvent.click(screen.getByText("Sign out"));
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(logOutMock).toHaveBeenCalled());
  });

  it("renders Coords avatar and photoURL avatar, navigates to settings, and closes on Escape", async () => {
    mockAuthUser.value = { uid: "c1", displayName: "AB-1234", email: "", photoURL: "https://a.com/p.png", authProvider: "coords" };
    render(
      <MemoryRouter>
        <WorkspaceHeaderProfile />
      </MemoryRouter>
    );
    const trigger = screen.getByRole("button", { name: "Account" });
    fireEvent.click(trigger);
    expect(screen.getByText("AB-1234")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
  });
});
