import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ResourceDetail } from "./ResourceDetail";

const { updateResourceMock, recordViewMock, permanentlyDeleteMock, addToastMock, setupVaultMock, mockProfile } = vi.hoisted(() => ({
  updateResourceMock: vi.fn(),
  recordViewMock: vi.fn(),
  permanentlyDeleteMock: vi.fn(),
  addToastMock: vi.fn(),
  setupVaultMock: vi.fn(),
  mockProfile: { value: { hasVaultPin: true } },
}));

vi.mock("../lib/api", () => ({
  api: {
    setupVault: setupVaultMock,
    getRelatedResources: vi.fn().mockResolvedValue({ related: [] }),
  },
}));
vi.mock("../contexts/DataContext", () => ({
  useData: () => ({
    resources: [
      sampleResource,
      { ...sampleResource, id: "r2", title: "Related Redis Note", tags: ["redis"], type: "note" },
    ],
    updateResource: updateResourceMock,
    recordView: recordViewMock,
    permanentlyDelete: permanentlyDeleteMock,
    profile: mockProfile.value,
    refresh: vi.fn(),
  }),
}));
vi.mock("../contexts/ToastContext", () => ({
  useToast: () => ({ addToast: addToastMock }),
}));
vi.mock("./ResourceMediaPreview", () => ({
  DetailMediaPreview: () => <div>DetailMediaStub</div>,
}));

const sampleResource: any = {
  id: "r1",
  ownerId: "u1",
  type: "link",
  title: "Redis Architecture",
  description: "Caching patterns",
  categoryId: "general",
  url: "https://redis.io",
  favorite: false,
  archived: false,
  locked: false,
  intentType: "knowledge",
  actionStatus: "saved",
  tags: ["redis"],
  milestones: [],
  deletedAt: null,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

describe("ResourceDetail", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    recordViewMock.mockResolvedValue(undefined);
    updateResourceMock.mockResolvedValue(undefined);
  });

  it("renders resource detail, records view on open, toggles favorite/lock, and closes", async () => {
    const onClose = vi.fn();
    render(
      <MemoryRouter>
        <ResourceDetail
          resource={sampleResource}
          categories={[{ id: "general", name: "General", isDefault: true } as any]}
          onClose={onClose}
        />
      </MemoryRouter>
    );

    await waitFor(() => expect(recordViewMock).toHaveBeenCalledWith("r1"));
    expect(screen.getByDisplayValue("Redis Architecture")).toBeInTheDocument();

    const lockBtn = screen.getByRole("button", { name: /Send to Vault/i });
    fireEvent.click(lockBtn);
    expect(updateResourceMock).toHaveBeenCalledWith("r1", { locked: true });

    const closeBtn = document.querySelector(".detail-panel header button") as HTMLButtonElement;
    fireEvent.click(closeBtn);
    expect(onClose).toHaveBeenCalled();
  });

  it("updates title, description, cluster, intent, status, reminder, favorite, archive, and trash", async () => {
    const onClose = vi.fn();
    render(
      <MemoryRouter>
        <ResourceDetail
          resource={sampleResource}
          categories={[
            { id: "general", name: "General", isDefault: true } as any,
            { id: "systems", name: "Systems", isDefault: false } as any,
          ]}
          onClose={onClose}
        />
      </MemoryRouter>
    );

    const titleInput = screen.getByDisplayValue("Redis Architecture");
    fireEvent.change(titleInput, { target: { value: "Redis Architecture v2" } });
    fireEvent.blur(titleInput);
    expect(updateResourceMock).toHaveBeenCalledWith("r1", { title: "Redis Architecture v2" });

    const descInput = screen.getByDisplayValue("Caching patterns");
    fireEvent.change(descInput, { target: { value: "Updated patterns" } });
    fireEvent.blur(descInput);
    expect(updateResourceMock).toHaveBeenCalledWith("r1", { description: "Updated patterns" });

    fireEvent.change(screen.getByLabelText("Cluster"), { target: { value: "systems" } });
    expect(updateResourceMock).toHaveBeenCalledWith("r1", { categoryId: "systems" });

    fireEvent.change(screen.getByLabelText("Intent"), { target: { value: "mission" } });
    expect(updateResourceMock).toHaveBeenCalledWith("r1", { intentType: "mission" });

    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "reviewed" } });
    expect(updateResourceMock).toHaveBeenCalledWith("r1", { actionStatus: "reviewed" });

    fireEvent.change(screen.getByLabelText("Remind me in..."), { target: { value: "tomorrow" } });
    await waitFor(() => expect(updateResourceMock).toHaveBeenCalledWith("r1", expect.objectContaining({ remindAt: expect.any(String) })));

    fireEvent.change(screen.getByLabelText("Remind me in..."), { target: { value: "custom" } });
    const dtInput = screen.getByPlaceholderText("Select date and time");
    fireEvent.change(dtInput, { target: { value: "2026-12-30T10:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Set" }));
    await waitFor(() =>
      expect(updateResourceMock).toHaveBeenCalledWith("r1", {
        remindAt: new Date("2026-12-30T10:00").toISOString(),
      })
    );

    // Similar discovery rendered
    expect(screen.getByText("Related Redis Note")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Favorite$/i }));
    expect(updateResourceMock).toHaveBeenCalledWith("r1", { favorite: true });

    fireEvent.click(screen.getByRole("button", { name: /^Archive$/i }));
    expect(updateResourceMock).toHaveBeenCalledWith("r1", { archived: true });

    fireEvent.click(screen.getByRole("button", { name: /Move to Trash/i }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it("renders noteBody, aiDescription, metadata author, and clickable tag pills", () => {
    render(
      <MemoryRouter>
        <ResourceDetail
          resource={{
            ...sampleResource,
            noteBody: "Full body notes",
            aiDescription: "AI generated summary",
            metadata: { siteName: "GitHub", author: "octocat" },
          }}
          categories={[{ id: "general", name: "General", isDefault: true } as any]}
          onClose={vi.fn()}
        />
      </MemoryRouter>
    );
    expect(screen.getByText("Full body notes")).toBeInTheDocument();
    expect(screen.getByText("AI generated summary")).toBeInTheDocument();
    expect(screen.getByText("octocat")).toBeInTheDocument();
    fireEvent.click(screen.getByText("redis"));
  });

  it("opens Vault PIN setup modal when hasVaultPin is false", async () => {
    mockProfile.value = { hasVaultPin: false };
    setupVaultMock.mockRejectedValueOnce(new Error("PIN fail")).mockResolvedValueOnce({ ok: true });
    render(
      <MemoryRouter>
        <ResourceDetail
          resource={{ ...sampleResource, fileName: "spec.pdf", lastViewedAt: "2026-01-02T00:00:00Z", viewCount: 3 }}
          categories={[{ id: "general", name: "General", isDefault: true } as any]}
          onClose={vi.fn()}
        />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole("button", { name: /Send to Vault/i }));
    expect(screen.getByText("Create Vault PIN")).toBeInTheDocument();
    const inputs = document.querySelectorAll(".vault-modal input");
    inputs.forEach((inp, i) => fireEvent.change(inp, { target: { value: String(i + 1) } }));
    await waitFor(() => expect(screen.getByText("PIN fail")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Set PIN" }));
    await waitFor(() => expect(setupVaultMock).toHaveBeenCalledTimes(2));
    mockProfile.value = { hasVaultPin: true };
  });

  it("handles locked resource unlock, Enter key on title, and clicking similar discovery", async () => {
    render(
      <MemoryRouter>
        <ResourceDetail
          resource={{ ...sampleResource, locked: true }}
          categories={[{ id: "general", name: "General", isDefault: true } as any]}
          onClose={vi.fn()}
        />
      </MemoryRouter>
    );

    const titleInput = screen.getByDisplayValue("Redis Architecture");
    fireEvent.keyDown(titleInput, { key: "Enter" });

    fireEvent.click(screen.getByRole("button", { name: /Remove from Vault/i }));
    expect(updateResourceMock).toHaveBeenCalledWith("r1", { locked: false });

    // Reminder error toast
    updateResourceMock.mockRejectedValueOnce(new Error("Reminder failed"));
    fireEvent.change(screen.getByLabelText("Remind me in..."), { target: { value: "tonight" } });
    await waitFor(() => expect(addToastMock).toHaveBeenCalledWith({ message: "Failed to set reminder.", type: "error" }));

    fireEvent.click(screen.getByText("Related Redis Note"));
  });

  it("displays Instagram DM source metadata and pending permalink state without treating temporary URL as canonical", () => {
    render(
      <MemoryRouter>
        <ResourceDetail
          resource={{
            ...sampleResource,
            url: undefined,
            title: "Instagram Reel",
            source: {
              platform: "instagram",
              ingestionMethod: "instagram_dm",
              contentType: "reel",
              mediaId: "18139494541428835",
              suppliedUrl: "https://lookaside.fbsbx.com/ig_messaging_cdn/?asset_id=18139494541428835",
              permalinkStatus: "pending_resolution",
            },
          }}
          categories={[{ id: "general", name: "General", isDefault: true } as any]}
          onClose={vi.fn()}
        />
      </MemoryRouter>
    );

    expect(screen.queryByText(/Open original/i)).not.toBeInTheDocument();
    expect(screen.getByText("Instagram DM (Reel)")).toBeInTheDocument();
    expect(screen.getByText("18139494541428835")).toBeInTheDocument();
    expect(screen.getByText("Pending resolution")).toBeInTheDocument();
  });
});
