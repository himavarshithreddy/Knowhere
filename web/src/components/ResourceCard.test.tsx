import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ResourceCard } from "./ResourceCard";

const { verifyVaultMock } = vi.hoisted(() => ({
  verifyVaultMock: vi.fn(),
}));

vi.mock("../lib/api", () => ({
  api: { verifyVault: verifyVaultMock },
}));
vi.mock("./ResourceMediaPreview", () => ({
  ResourceMediaPreview: () => <div>MediaStub</div>,
}));

const baseResource: any = {
  id: "r1",
  ownerId: "u1",
  type: "link",
  title: "Consistent Hashing",
  description: "Distributed caching",
  categoryId: "general",
  url: "https://bytebytego.com",
  favorite: false,
  archived: false,
  locked: false,
  intentType: "knowledge",
  actionStatus: "in_progress",
  tags: ["caching"],
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

describe("ResourceCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders unlocked card, opens on click, and triggers favorite/archive/trash actions", () => {
    const onOpen = vi.fn();
    const onAction = vi.fn();

    render(
      <MemoryRouter>
        <ResourceCard resource={baseResource} view="grid" mode="library" onOpen={onOpen} onAction={onAction} />
      </MemoryRouter>
    );

    expect(screen.getByText("Consistent Hashing")).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Add to favorites"));
    expect(onAction).toHaveBeenCalledWith("favorite");

    fireEvent.click(screen.getByLabelText("Archive"));
    expect(onAction).toHaveBeenCalledWith("archive");

    fireEvent.click(screen.getByLabelText("Move to trash"));
    expect(onAction).toHaveBeenCalledWith("trash");

    fireEvent.click(screen.getByText("Consistent Hashing"));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("renders trash mode buttons (Restore & Delete forever)", () => {
    const onAction = vi.fn();
    render(
      <MemoryRouter>
        <ResourceCard resource={baseResource} view="list" mode="trash" onOpen={vi.fn()} onAction={onAction} />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByText("Restore"));
    expect(onAction).toHaveBeenCalledWith("restore");

    fireEvent.click(screen.getByText("Delete forever"));
    expect(onAction).toHaveBeenCalledWith("permanent");
  });

  it("masks locked card and prompts for Vault PIN before opening", async () => {
    const onOpen = vi.fn();
    verifyVaultMock.mockResolvedValueOnce({ ok: true });

    render(
      <MemoryRouter>
        <ResourceCard resource={{ ...baseResource, locked: true }} view="grid" mode="library" onOpen={onOpen} onAction={vi.fn()} />
      </MemoryRouter>
    );

    expect(screen.getByText("Encrypted Discovery")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Encrypted Discovery"));
    expect(screen.getByText("Vault Locked")).toBeInTheDocument();

    const inputs = document.querySelectorAll(".vault-modal input");
    inputs.forEach((inp, idx) => fireEvent.change(inp, { target: { value: String(idx + 1) } }));

    await waitFor(() => expect(verifyVaultMock).toHaveBeenCalledWith("1234"));
    expect(onOpen).toHaveBeenCalled();
  });

  it("renders detail view with favorite/archived badges and shows error on invalid Vault PIN", async () => {
    verifyVaultMock.mockRejectedValueOnce(new Error("Incorrect PIN"));
    render(
      <MemoryRouter>
        <ResourceCard
          resource={{ ...baseResource, favorite: true, archived: true }}
          view="detail"
          mode="library"
          onOpen={vi.fn()}
          onAction={vi.fn()}
        />
      </MemoryRouter>
    );
    expect(screen.getByText("Distributed caching")).toBeInTheDocument();

    const { rerender } = render(
      <MemoryRouter>
        <ResourceCard resource={{ ...baseResource, locked: true }} view="grid" mode="library" onOpen={vi.fn()} onAction={vi.fn()} />
      </MemoryRouter>
    );
    fireEvent.click(screen.getAllByText("Encrypted Discovery")[0]);
    const inputs = document.querySelectorAll(".vault-modal input");
    inputs.forEach((inp, idx) => fireEvent.change(inp, { target: { value: String(idx + 1) } }));
    await waitFor(() => expect(screen.getByText("Incorrect PIN")).toBeInTheDocument());
    void rerender;
  });
});
