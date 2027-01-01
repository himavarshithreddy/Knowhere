import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Library } from "./Library";

const { updateResourceMock, permanentlyDeleteMock, emptyTrashMock, updatePreferencesMock, addToastMock, dataState } = vi.hoisted(() => ({
  updateResourceMock: vi.fn(),
  permanentlyDeleteMock: vi.fn(),
  emptyTrashMock: vi.fn(),
  updatePreferencesMock: vi.fn(),
  addToastMock: vi.fn(),
  dataState: { loading: false, error: "", resources: null as any, categories: null as any },
}));

const sampleResources = [
  {
    id: "r1",
    title: "Redis Caching",
    description: "Distributed cache",
    type: "link",
    url: "https://redis.io",
    categoryId: "general",
    favorite: true,
    archived: false,
    locked: false,
    intentType: "knowledge",
    actionStatus: "saved",
    tags: ["redis"],
    deletedAt: null,
    createdAt: "2026-01-02T00:00:00Z",
    updatedAt: "2026-01-02T00:00:00Z",
  },
  {
    id: "r3",
    title: "Algorithm Notes",
    description: "Graphs",
    type: "note",
    categoryId: "general",
    favorite: false,
    archived: false,
    locked: false,
    intentType: "knowledge",
    actionStatus: "saved",
    tags: ["algo"],
    viewCount: 5,
    deletedAt: null,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  },
  {
    id: "r2",
    title: "Trashed Note",
    description: "Old",
    type: "note",
    categoryId: "general",
    favorite: false,
    archived: false,
    locked: false,
    intentType: "unclassified",
    actionStatus: "saved",
    tags: [],
    deletedAt: "2026-01-03T00:00:00Z",
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-03T00:00:00Z",
  },
];

vi.mock("../contexts/DataContext", () => ({
  useData: () => ({
    profile: { preferences: { view: "grid", density: "comfortable" } },
    resources: dataState.resources ?? sampleResources,
    categories: dataState.categories ?? [{ id: "general", name: "General", isDefault: true, order: 0 }],
    loading: dataState.loading,
    error: dataState.error,
    updateResource: updateResourceMock,
    permanentlyDelete: permanentlyDeleteMock,
    emptyTrash: emptyTrashMock,
    updatePreferences: updatePreferencesMock,
  }),
}));
vi.mock("../contexts/ToastContext", () => ({ useToast: () => ({ addToast: addToastMock }) }));
vi.mock("../lib/api", () => ({ api: { trackSearch: vi.fn().mockResolvedValue({ ok: true }) } }));
vi.mock("../components/WorkspaceHeaderMeta", () => ({ WorkspaceHeaderMeta: ({ eyebrow }: any) => <div>{eyebrow}</div> }));
vi.mock("../components/WorkspaceHeaderActions", () => ({ WorkspaceHeaderActions: () => <div /> }));
vi.mock("../components/CategoryCard", () => ({
  CategoryCard: ({ category, count, onOpen }: any) => <button onClick={onOpen}>{category.name} ({count})</button>,
}));
vi.mock("../components/ResourceCard", () => ({
  ResourceCard: ({ resource, onOpen, onAction }: any) => (
    <div>
      <button onClick={onOpen}>{resource.title}</button>
      {onAction && (
        <>
          <button onClick={() => onAction("favorite")}>fav-{resource.id}</button>
          <button onClick={() => onAction("archive")}>arch-{resource.id}</button>
          <button onClick={() => onAction("trash")}>trash-{resource.id}</button>
          <button onClick={() => onAction("restore")}>restore-{resource.id}</button>
          <button onClick={() => onAction("permanent")}>perm-{resource.id}</button>
        </>
      )}
    </div>
  ),
}));
vi.mock("../components/ResourceForm", () => ({ ResourceForm: () => <div>ResourceFormStub</div> }));
vi.mock("../components/ResourceDetail", () => ({ ResourceDetail: () => null }));
vi.mock("../components/ToolbarMenu", () => ({
  ToolbarMenu: ({ label, "aria-label": ariaLabel, onChange, options }: any) => (
    <select aria-label={ariaLabel || label} onChange={(e) => onChange(e.target.value)}>
      {options.map((o: any) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  ),
}));

describe("Library page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        observe = vi.fn();
        disconnect = vi.fn();
      }
    );
  });

  it("renders cluster view, searches resources, and switches to All discoveries", () => {
    render(
      <MemoryRouter initialEntries={["/library"]}>
        <Library mode="library" />
      </MemoryRouter>
    );

    expect(screen.getByText("General (2)")).toBeInTheDocument();

    const search = screen.getByPlaceholderText(/Search links, notes, and transcripts/i);
    fireEvent.change(search, { target: { value: "Redis" } });
    expect(screen.getByText("Redis Caching")).toBeInTheDocument();

    fireEvent.change(search, { target: { value: "" } });
    fireEvent.click(screen.getByText("All discoveries"));
    expect(screen.getByText("Redis Caching")).toBeInTheDocument();
  });

  it("renders favorites and trash modes with empty trash action", () => {
    const { rerender } = render(
      <MemoryRouter initialEntries={["/favorites"]}>
        <Library mode="favorites" />
      </MemoryRouter>
    );
    expect(screen.getByText("Redis Caching")).toBeInTheDocument();

    rerender(
      <MemoryRouter initialEntries={["/trash"]}>
        <Library mode="trash" />
      </MemoryRouter>
    );
    expect(screen.getByText("Trashed Note")).toBeInTheDocument();

    vi.stubGlobal("confirm", () => true);
    fireEvent.click(screen.getByText("restore-r2"));
    expect(updateResourceMock).toHaveBeenCalledWith("r2", { deletedAt: null });

    fireEvent.click(screen.getByText("perm-r2"));
    expect(permanentlyDeleteMock).toHaveBeenCalledWith(sampleResources[2]);

    fireEvent.click(screen.getByText("Empty Trash"));
    expect(emptyTrashMock).toHaveBeenCalled();
  });

  it("handles view toggles, sort/intent filters, and resource actions in All discoveries", async () => {
    updateResourceMock.mockResolvedValue(undefined);
    render(
      <MemoryRouter initialEntries={["/library?browse=resources"]}>
        <Library mode="library" />
      </MemoryRouter>
    );

    expect(screen.getByText("Redis Caching")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Filter by cluster"), { target: { value: "general" } });
    fireEvent.change(screen.getByLabelText("Filter by intent"), { target: { value: "knowledge" } });
    fireEvent.change(screen.getByLabelText("Sort order"), { target: { value: "oldest" } });
    fireEvent.change(screen.getByLabelText("Sort order"), { target: { value: "title" } });
    fireEvent.change(screen.getByLabelText("Sort order"), { target: { value: "most_viewed" } });

    const tagTrigger = screen.queryByLabelText("Filter by tag");
    if (tagTrigger) {
      fireEvent.click(tagTrigger);
      const opt = screen.queryByText("redis");
      if (opt) fireEvent.click(opt);
    }

    fireEvent.click(screen.getByLabelText("Grid view"));
    expect(updatePreferencesMock).toHaveBeenCalledWith({ view: "grid" });

    // Switch back to Clusters tab
    fireEvent.click(screen.getByRole("button", { name: "Clusters" }));
    expect(screen.getByText("General (2)")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "All discoveries" }));

    fireEvent.click(screen.getByLabelText("List view"));
    expect(updatePreferencesMock).toHaveBeenCalledWith({ view: "list" });

    fireEvent.click(screen.getByLabelText("Detail view: show full descriptions"));
    expect(updatePreferencesMock).toHaveBeenCalledWith({ view: "detail" });

    fireEvent.click(screen.getByText("fav-r1"));
    expect(updateResourceMock).toHaveBeenCalledWith("r1", { favorite: false });

    fireEvent.click(screen.getByText("arch-r1"));
    expect(updateResourceMock).toHaveBeenCalledWith("r1", { archived: true });

    fireEvent.click(screen.getByText("trash-r1"));

    // Open detail & click empty search state
    fireEvent.click(screen.getByText("Redis Caching"));
    fireEvent.change(screen.getByPlaceholderText(/Search links, notes, and transcripts/i), { target: { value: "zzzznomatch" } });
    expect(screen.getByText(/No matches for/i)).toBeInTheDocument();
  });

  it("opens category from clusters view and renders archive mode", () => {
    const { rerender } = render(
      <MemoryRouter initialEntries={["/library"]}>
        <Library mode="library" />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByText("General (2)"));
    expect(screen.getByText("Redis Caching")).toBeInTheDocument();

    rerender(
      <MemoryRouter initialEntries={["/archive"]}>
        <Library mode="archive" />
      </MemoryRouter>
    );
    expect(screen.getByText("Archive")).toBeInTheDocument();
  });

  it("filters by tag URL param and renders add form from URL param", () => {
    render(
      <MemoryRouter initialEntries={["/library?browse=resources&tag=redis&add=1"]}>
        <Library mode="library" />
      </MemoryRouter>
    );
    expect(screen.getByText("Redis Caching")).toBeInTheDocument();
    expect(screen.getByText("ResourceFormStub")).toBeInTheDocument();
  });

  it("opens form via FAB and filters by category query param", () => {
    render(
      <MemoryRouter initialEntries={["/library?category=general"]}>
        <Library mode="library" />
      </MemoryRouter>
    );
    expect(screen.getByText("Redis Caching")).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Log discovery"));
    expect(screen.getByText("ResourceFormStub")).toBeInTheDocument();
  });

  it("renders loading skeletons, error banner, and empty states across modes", () => {
    dataState.loading = true;
    dataState.error = "Sync failed";
    const { rerender } = render(
      <MemoryRouter initialEntries={["/library"]}>
        <Library mode="library" />
      </MemoryRouter>
    );
    expect(screen.getByText("Sync failed")).toBeInTheDocument();

    dataState.loading = false;
    dataState.error = "";
    dataState.resources = [];
    dataState.categories = [];
    rerender(
      <MemoryRouter initialEntries={["/library"]}>
        <Library mode="library" />
      </MemoryRouter>
    );
    expect(screen.getByText("No clusters yet")).toBeInTheDocument();

    rerender(
      <MemoryRouter initialEntries={["/favorites"]}>
        <Library mode="favorites" />
      </MemoryRouter>
    );
    rerender(
      <MemoryRouter initialEntries={["/trash"]}>
        <Library mode="trash" />
      </MemoryRouter>
    );

    dataState.resources = null;
    dataState.categories = null;
  });
});
