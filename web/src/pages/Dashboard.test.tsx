import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Dashboard } from "./Dashboard";

const { mockGetDashboardData } = vi.hoisted(() => ({
  mockGetDashboardData: vi.fn(),
}));

vi.mock("../lib/api", () => ({
  api: {
    getDashboardData: mockGetDashboardData,
  },
}));
vi.mock("../contexts/DataContext", () => ({
  useData: () => ({
    profile: { uid: "u-dash" },
    categories: [{ id: "general", name: "General", isDefault: true }],
    resources: [
      { id: "r1", title: "Redis Caching", type: "link", categoryId: "general", intentType: "knowledge", actionStatus: "saved", tags: [], createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z" },
    ],
  }),
}));
vi.mock("../components/WorkspaceHeaderMeta", () => ({ WorkspaceHeaderMeta: ({ eyebrow }: any) => <div>{eyebrow}</div> }));
vi.mock("../components/WorkspaceHeaderActions", () => ({ WorkspaceHeaderActions: () => <div /> }));
vi.mock("../components/IntelligencePanel", () => ({ IntelligencePanel: ({ data }: any) => <div>{data.summary}</div> }));
vi.mock("../components/TransmissionCard", () => ({
  TransmissionCard: ({ resource, reason, onOpen, onDismiss }: any) => (
    <div>
      <span>{resource.title} - {reason}</span>
      <button onClick={onOpen}>OpenT</button>
      <button onClick={onDismiss}>DismissT</button>
    </div>
  ),
}));
vi.mock("../components/MissionCard", () => ({
  MissionCard: ({ resource, onOpen }: any) => <button onClick={onOpen}>{resource.title}</button>,
}));
vi.mock("../components/BrokenPromiseCard", () => ({
  BrokenPromiseCard: ({ resource, onOpen }: any) => <button onClick={onOpen}>{resource.title}</button>,
}));
vi.mock("../components/OpportunityCard", () => ({
  OpportunityCard: ({ resource, onOpen }: any) => <button onClick={onOpen}>{resource.title}</button>,
}));
vi.mock("../components/InterestMap", () => ({ InterestMap: () => <div>InterestMapStub</div> }));
vi.mock("../components/ResourceDetail", () => ({ ResourceDetail: ({ resource }: any) => resource ? <div>Detail:{resource.title}</div> : null }));
vi.mock("../components/ResourceForm", () => ({ ResourceForm: ({ open, onClose }: any) => open ? <button onClick={onClose}>CloseForm</button> : null }));

describe("Dashboard page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetDashboardData.mockResolvedValue({
      intelligence: { summary: "Strong activation" },
      transmissions: [{ resource: { id: "r1", title: "Redis Caching" }, reason: "Matched search" }],
      activeMissions: [{ id: "m1", title: "Ship App" }],
      brokenPromises: [{ id: "b1", title: "Old Goal" }],
      opportunities: [{ id: "o1", title: "SaaS Idea" }],
      weeklyRecap: { newSavesThisWeek: 2, reviewedThisWeek: 1, projectsStarted: 1, projectsCompleted: 0, itemsGoneDormant: 0, topTagsThisWeek: [] },
    });
  });

  it("renders dashboard sections, dismisses transmissions, and opens resource form", async () => {
    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <Dashboard />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText("Strong activation")).toBeInTheDocument());
    expect(screen.getByText(/Redis Caching - Matched search/)).toBeInTheDocument();
    expect(screen.getByText("Ship App")).toBeInTheDocument();
    expect(screen.getByText("Old Goal")).toBeInTheDocument();
    expect(screen.getByText("SaaS Idea")).toBeInTheDocument();

    fireEvent.click(screen.getByText("OpenT"));
    expect(screen.getByText("Detail:Redis Caching")).toBeInTheDocument();

    fireEvent.click(screen.getByText("DismissT"));
    expect(screen.queryByText(/Redis Caching - Matched search/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByText("Ship App"));
    fireEvent.click(screen.getByText("Old Goal"));
    fireEvent.click(screen.getByText("SaaS Idea"));

    fireEvent.click(screen.getByLabelText("Log discovery"));
    expect(screen.getByText("CloseForm")).toBeInTheDocument();
    fireEvent.click(screen.getByText("CloseForm"));
  });
});
