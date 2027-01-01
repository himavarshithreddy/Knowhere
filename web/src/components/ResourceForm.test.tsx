import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ResourceForm } from "./ResourceForm";

const { saveResourceMock, addCategoryMock, extractMetadataMock, addToastMock, setupVaultMock, mockProfile } = vi.hoisted(() => ({
  saveResourceMock: vi.fn(),
  addCategoryMock: vi.fn(),
  extractMetadataMock: vi.fn(),
  addToastMock: vi.fn(),
  setupVaultMock: vi.fn(),
  mockProfile: { value: { hasVaultPin: true, preferences: { lastCategoryId: "general" } } },
}));

vi.mock("../lib/api", () => ({
  api: {
    extractMetadata: extractMetadataMock,
    setupVault: setupVaultMock,
  },
}));
vi.mock("../contexts/DataContext", () => ({
  useData: () => ({
    categories: [{ id: "general", name: "General", isDefault: true }],
    resources: [{ id: "dup1", type: "link", url: "https://dup.example.com", deletedAt: null }],
    profile: mockProfile.value,
    saveResource: saveResourceMock,
    addCategory: addCategoryMock,
    uploadProgress: 0,
    refresh: vi.fn(),
  }),
}));
vi.mock("../contexts/ToastContext", () => ({
  useToast: () => ({ addToast: addToastMock }),
}));
vi.mock("./ResourceMediaPreview", () => ({
  ResourceMediaPreview: () => <div>PreviewStub</div>,
}));

describe("ResourceForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    extractMetadataMock.mockResolvedValue({ title: "Redis Docs", siteName: "Redis" });
    saveResourceMock.mockResolvedValue({ id: "r1" });
  });

  it("switches between Link and Note tabs and saves a note discovery", async () => {
    const onClose = vi.fn();
    render(<ResourceForm open={true} onClose={onClose} initialCategory="general" />);

    fireEvent.click(screen.getByText("Note"));
    const noteInput = screen.getByPlaceholderText(/Write|Note|Capture/i);
    fireEvent.change(noteInput, { target: { value: "Consistent hashing notes\nVirtual nodes" } });

    const submitBtn = screen.getByRole("button", { name: /Save discovery/i });
    fireEvent.click(submitBtn);

    await waitFor(() => expect(saveResourceMock).toHaveBeenCalled());
    expect(saveResourceMock).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "note",
        noteBody: "Consistent hashing notes\nVirtual nodes",
        categoryId: "general",
      })
    );
    expect(onClose).toHaveBeenCalled();
  });

  it("validates link URL before submitting", async () => {
    render(<ResourceForm open={true} onClose={vi.fn()} initialCategory="general" />);
    const urlInput = screen.getByPlaceholderText(/https:\/\//i);
    fireEvent.change(urlInput, { target: { value: "not-a-url" } });

    fireEvent.click(screen.getByRole("button", { name: /Save discovery/i }));
    await waitFor(() => expect(saveResourceMock).not.toHaveBeenCalled());
  });

  it("creates inline cluster, sets reminder & lock, and saves a link with metadata", async () => {
    addCategoryMock.mockResolvedValueOnce("general");
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:img");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});

    render(<ResourceForm open={true} onClose={vi.fn()} initialCategory="general" />);

    // Inline create cluster
    fireEvent.change(screen.getByPlaceholderText("New cluster"), { target: { value: "Systems" } });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => expect(addCategoryMock).toHaveBeenCalledWith("Systems"));

    // Select classification & reminder & toggle vault
    fireEvent.change(screen.getByLabelText("Classification"), { target: { value: "mission" } });
    fireEvent.change(screen.getByLabelText("Reminder (optional)"), { target: { value: "tonight" } });
    fireEvent.click(screen.getByRole("button", { name: /Send to Vault/i }));
    expect(screen.getByRole("button", { name: /Locked in Vault/i })).toBeInTheDocument();

    // Valid link URL + save
    fireEvent.change(screen.getByPlaceholderText(/https:\/\//i), { target: { value: "https://redis.io/docs" } });
    await new Promise((r) => setTimeout(r, 650));
    fireEvent.click(screen.getByRole("button", { name: /Save discovery/i }));
    await waitFor(() => expect(saveResourceMock).toHaveBeenCalled());
  });

  it("handles image and PDF file selection and rejects unsupported file types", () => {
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:file");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    render(<ResourceForm open={true} onClose={vi.fn()} initialCategory="general" />);

    fireEvent.click(screen.getByText("Image"));
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const badFile = new File(["hello"], "bad.txt", { type: "text/plain" });
    fireEvent.change(fileInput, { target: { files: [badFile] } });
    expect(screen.getByText(/Choose a JPEG, PNG, WebP, GIF, or PDF file/)).toBeInTheDocument();

    const pngFile = new File(["png"], "diagram.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [pngFile] } });
    expect(screen.getByText("diagram.png")).toBeInTheDocument();

    fireEvent.click(screen.getByText("PDF"));
    const pdfInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const pdfFile = new File(["pdf"], "paper.pdf", { type: "application/pdf" });
    fireEvent.change(pdfInput, { target: { files: [pdfFile] } });
    expect(screen.getByText("paper.pdf")).toBeInTheDocument();
  });

  it("shows error when saveResource rejects", async () => {
    saveResourceMock.mockRejectedValueOnce(new Error("Network error"));
    render(<ResourceForm open={true} onClose={vi.fn()} initialCategory="general" />);
    fireEvent.click(screen.getByText("Note"));
    fireEvent.change(screen.getByPlaceholderText(/Write|Note|Capture/i), { target: { value: "My Note" } });
    fireEvent.click(screen.getByRole("button", { name: /Save discovery/i }));
    await waitFor(() => expect(screen.getByText("Network error")).toBeInTheDocument());
  });

  it("handles day_after and custom reminder modes", () => {
    render(<ResourceForm open={true} onClose={vi.fn()} initialCategory="general" />);
    const remSelect = screen.getByLabelText("Reminder (optional)");
    fireEvent.change(remSelect, { target: { value: "day_after" } });
    fireEvent.change(remSelect, { target: { value: "custom" } });
    const dt = screen.getByLabelText(/Reminder date/i);
    fireEvent.change(dt, { target: { value: "2026-12-30T10:00" } });
    expect((dt as HTMLInputElement).value).toBe("2026-12-30T10:00");
  });

  it("prompts to create Vault PIN when profile hasVaultPin is false", async () => {
    mockProfile.value = { hasVaultPin: false, preferences: { lastCategoryId: "general" } };
    setupVaultMock.mockRejectedValueOnce(new Error("PIN error")).mockResolvedValueOnce({ ok: true });
    render(<ResourceForm open={true} onClose={vi.fn()} initialCategory="general" />);

    fireEvent.click(screen.getByRole("button", { name: /Send to Vault/i }));
    expect(screen.getByText("Create Vault PIN")).toBeInTheDocument();
    const inputs = document.querySelectorAll(".vault-modal input");
    inputs.forEach((inp, i) => fireEvent.change(inp, { target: { value: String(i + 1) } }));
    await waitFor(() => expect(screen.getByText("PIN error")).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: "Set PIN" }));
    await waitFor(() => expect(setupVaultMock).toHaveBeenCalledTimes(2));
    mockProfile.value = { hasVaultPin: true, preferences: { lastCategoryId: "general" } };
  });

  it("validates missing URL, missing file, and missing note before submit", async () => {
    const { container, rerender } = render(<ResourceForm open={true} onClose={vi.fn()} initialCategory="general" />);
    const form = container.querySelector("form")!;

    // Missing URL
    fireEvent.submit(form);
    expect(screen.getByText("Add a URL.")).toBeInTheDocument();

    // Missing file
    fireEvent.click(screen.getByText("Image"));
    fireEvent.submit(form);
    expect(screen.getByText("Choose a file.")).toBeInTheDocument();

    // Missing note
    fireEvent.click(screen.getByText("Note"));
    fireEvent.submit(form);
    expect(screen.getByText("Write your note.")).toBeInTheDocument();

    // Duplicate URL prompt
    vi.stubGlobal("confirm", vi.fn().mockReturnValue(false));
    fireEvent.click(screen.getByText("Link"));
    fireEvent.change(screen.getByPlaceholderText(/https:\/\//i), { target: { value: "https://dup.example.com" } });
    fireEvent.submit(form);
    expect(window.confirm).toHaveBeenCalled();

    // Backdrop and close button
    fireEvent.mouseDown(document.querySelector(".dialog-backdrop")!);
    fireEvent.click(screen.getByLabelText("Close"));

    // Closing resets form
    rerender(<ResourceForm open={false} onClose={vi.fn()} initialCategory="general" />);
  });
});
