import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Missions } from "./Missions";

const { updateResourceMock } = vi.hoisted(() => ({
  updateResourceMock: vi.fn(),
}));

const missionList = [
  {
    id: "m1",
    title: "Build MCP",
    intentType: "mission",
    actionStatus: "in_progress",
    categoryId: "general",
    tags: ["mcp"],
    milestones: [{ id: "1", text: "Step 1", completed: true }],
    targetDate: new Date().toISOString(),
  },
  {
    id: "m2",
    title: "Learn Rust",
    intentType: "mission",
    actionStatus: "saved",
    categoryId: "general",
    tags: [],
    targetDate: new Date(Date.now() - 2 * 86_400_000).toISOString(),
  },
  {
    id: "m3",
    title: "Shipped Feature",
    intentType: "mission",
    actionStatus: "completed",
    categoryId: "general",
    tags: [],
  },
  {
    id: "m4",
    title: "Old Project",
    intentType: "mission",
    actionStatus: "dormant",
    categoryId: "general",
    tags: [],
  },
];

vi.mock("../contexts/DataContext", () => ({
  useData: () => ({
    resources: missionList,
    categories: [{ id: "general", name: "General" }],
    updateResource: updateResourceMock,
  }),
}));
vi.mock("../components/WorkspaceHeaderMeta", () => ({ WorkspaceHeaderMeta: () => <div /> }));
vi.mock("../components/WorkspaceHeaderActions", () => ({ WorkspaceHeaderActions: () => <div /> }));
vi.mock("../components/MissionDetail", () => ({
  MissionDetail: ({ resource, onClose }: any) => resource ? <button onClick={onClose}>CloseDetail:{resource.title}</button> : null,
}));

describe("Missions page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("switches tabs, toggles mission completion status, and opens MissionDetail", () => {
    render(
      <MemoryRouter initialEntries={["/missions"]}>
        <Missions />
      </MemoryRouter>
    );

    expect(screen.getByText("Build MCP")).toBeInTheDocument();
    expect(screen.queryByText("Learn Rust")).not.toBeInTheDocument();

    fireEvent.click(screen.getByText(/Planned \(1\)/));
    expect(screen.getByText("Learn Rust")).toBeInTheDocument();

    fireEvent.click(screen.getByText(/Completed \(1\)/));
    expect(screen.getByText("Shipped Feature")).toBeInTheDocument();

    fireEvent.click(screen.getByText(/Dormant \(1\)/));
    expect(screen.getByText("Old Project")).toBeInTheDocument();

    fireEvent.click(screen.getByText("All"));
    expect(screen.getByText("Build MCP")).toBeInTheDocument();

    // Toggle completion on first mission
    const checkboxes = document.querySelectorAll(".mission-checkbox");
    fireEvent.click(checkboxes[0]);
    expect(updateResourceMock).toHaveBeenCalledWith("m1", { actionStatus: "completed" });

    // Open and close detail
    fireEvent.click(screen.getByText("Build MCP"));
    expect(screen.getByText("CloseDetail:Build MCP")).toBeInTheDocument();
    fireEvent.click(screen.getByText("CloseDetail:Build MCP"));
  });
});
