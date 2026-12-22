import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import { DataProvider, useData } from "./DataContext";

const { mockUser, mockApi } = vi.hoisted(() => ({
  mockUser: { value: { uid: "u1" } as any },
  mockApi: {
    getProfile: vi.fn(),
    getCategories: vi.fn(),
    getResources: vi.fn(),
    createResource: vi.fn(),
    uploadFile: vi.fn(),
    extractMetadata: vi.fn(),
    updateResource: vi.fn(),
    deleteResource: vi.fn(),
    emptyTrash: vi.fn(),
    recordView: vi.fn(),
    createCategory: vi.fn(),
    renameCategory: vi.fn(),
    reorderCategories: vi.fn(),
    deleteCategory: vi.fn(),
    updateProfile: vi.fn(),
  },
}));

vi.mock("./AuthContext", () => ({
  useAuth: () => ({ user: mockUser.value }),
}));
vi.mock("../lib/api", () => ({ api: mockApi }));

let ctxRef: ReturnType<typeof useData> | null = null;
function DataProbe() {
  ctxRef = useData();
  return <div data-testid="count">{ctxRef.resources.length}</div>;
}

describe("DataContext", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ctxRef = null;
    mockUser.value = { uid: "u1" };
    mockApi.getProfile.mockResolvedValue({ uid: "u1", onboardingComplete: true, preferences: {} });
    mockApi.getCategories.mockResolvedValue([{ id: "general", name: "General", order: 0 }]);
    mockApi.getResources.mockResolvedValue([{ id: "r1", title: "Saved", viewCount: 0 }]);
  });

  it("loads profile, categories, and resources on mount, and clears when signed out", async () => {
    const { rerender } = render(
      <DataProvider>
        <DataProbe />
      </DataProvider>
    );

    await waitFor(() => expect(screen.getByTestId("count").textContent).toBe("1"));
    expect(ctxRef?.categories).toHaveLength(1);

    mockUser.value = null;
    rerender(
      <DataProvider>
        <DataProbe />
      </DataProvider>
    );
    await waitFor(() => expect(screen.getByTestId("count").textContent).toBe("0"));
  });

  it("handles saveResource (note + file rollback on error), recordView, categories CRUD, and preferences", async () => {
    render(
      <DataProvider>
        <DataProbe />
      </DataProvider>
    );
    await waitFor(() => expect(ctxRef?.loading).toBe(false));

    mockApi.createResource.mockResolvedValueOnce({ id: "r2", title: "New" });
    await act(async () => {
      await ctxRef!.saveResource({ type: "note", title: "New", description: "D", categoryId: "general" });
    });
    expect(mockApi.createResource).toHaveBeenCalled();

    mockApi.createResource.mockResolvedValueOnce({ id: "r2b", title: "Link" });
    mockApi.extractMetadata.mockResolvedValueOnce({ title: "Link Meta", siteName: "Site" });
    await act(async () => {
      await ctxRef!.saveResource({
        type: "link",
        url: "https://example.com",
        title: "Link",
        description: "D",
        categoryId: "general",
        enrichMetadataInBackground: true,
      });
    });

    // Rollback on upload failure
    mockApi.createResource.mockResolvedValueOnce({ id: "r3" });
    mockApi.uploadFile.mockRejectedValueOnce(new Error("upload err"));
    mockApi.deleteResource.mockResolvedValueOnce({ ok: true });
    await expect(
      ctxRef!.saveResource({ type: "note", title: "F", description: "", categoryId: "general", file: new File(["x"], "x.png") })
    ).rejects.toThrow("upload err");
    expect(mockApi.deleteResource).toHaveBeenCalledWith("r3");

    mockApi.recordView.mockResolvedValueOnce({ viewCount: 1, lastViewedAt: "2026-01-01T00:00:00Z" });
    await act(async () => {
      await ctxRef!.recordView("r1", "open");
    });

    mockApi.createCategory.mockResolvedValueOnce({ id: "c2", name: "DSA", order: 1 });
    mockApi.renameCategory.mockResolvedValueOnce({ id: "c2", name: "Algorithms", order: 1 });
    mockApi.reorderCategories.mockResolvedValueOnce([{ id: "c2", name: "Algorithms", order: 0 }]);
    mockApi.deleteCategory.mockResolvedValueOnce({ ok: true });
    mockApi.updateProfile.mockResolvedValue({ uid: "u1", onboardingComplete: true, preferences: { view: "list" } });

    await act(async () => {
      const cid = await ctxRef!.addCategory("DSA");
      expect(cid).toBe("c2");
      await ctxRef!.renameCategory("c2", "Algorithms");
      await ctxRef!.reorderCategories([{ id: "c2" } as any]);
      await ctxRef!.removeCategory("c2", "general");
      await ctxRef!.updatePreferences({ view: "list" });
      await ctxRef!.completeOnboarding();
      await ctxRef!.emptyTrash();
      mockApi.updateResource.mockResolvedValueOnce({ id: "r1", title: "Saved Updated" });
      await ctxRef!.updateResource("r1", { title: "Saved Updated" });
      mockApi.deleteResource.mockResolvedValueOnce({ ok: true });
      await ctxRef!.permanentlyDelete({ id: "r1" } as any);
      await ctxRef!.refresh({ background: true });
    });

    expect(mockApi.emptyTrash).toHaveBeenCalled();
    expect(mockApi.updateResource).toHaveBeenCalledWith("r1", { title: "Saved Updated" });
  });
});
