import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { MissionDetail } from "./MissionDetail";
import { Sidebar } from "./Sidebar";
import { InterestMap } from "./InterestMap";
import { MissionCard } from "./MissionCard";
import { BrokenPromiseCard } from "./BrokenPromiseCard";
import { OpportunityCard } from "./OpportunityCard";
import { TransmissionCard } from "./TransmissionCard";
import { CategoryCard } from "./CategoryCard";
import { WeeklyRecap } from "./WeeklyRecap";
import { StatsPanel } from "./StatsPanel";
import { SignOutButton } from "./SignOutButton";
import { ResourceMediaPreview, DetailMediaPreview } from "./ResourceMediaPreview";
import { BrandMark } from "./BrandMark";
import { AppLoader } from "./AppLoader";

const { updateResourceMock, refreshMock, logOutMock, getInterestsMock, getStatsMock } = vi.hoisted(() => ({
  updateResourceMock: vi.fn(),
  refreshMock: vi.fn(),
  logOutMock: vi.fn(),
  getInterestsMock: vi.fn(),
  getStatsMock: vi.fn(),
}));

vi.mock("../lib/api", () => ({
  api: {
    getInterests: getInterestsMock,
    getStats: getStatsMock,
  },
}));
vi.mock("../contexts/DataContext", () => ({
  useData: () => ({
    categories: [{ id: "general", name: "General", order: 0, isDefault: true }],
    refresh: refreshMock,
    updateResource: updateResourceMock,
  }),
}));
vi.mock("../contexts/AuthContext", () => ({
  useAuth: () => ({
    user: { uid: "u1", displayName: "Alex", authProvider: "google" },
    logOut: logOutMock,
  }),
}));

const sampleResource: any = {
  id: "r1",
  ownerId: "u1",
  type: "link",
  title: "Consistent Hashing",
  description: "Distributed caching ring",
  categoryId: "general",
  url: "https://bytebytego.com",
  intentType: "mission",
  actionStatus: "in_progress",
  tags: ["caching"],
  milestones: [{ id: "m1", text: "Read", completed: false }],
  targetDate: "2026-06-01T00:00:00Z",
  createdAt: new Date(Date.now() - 40 * 86_400_000).toISOString(),
  updatedAt: new Date().toISOString(),
};

describe("Web widgets & cards batch", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getInterestsMock.mockResolvedValue({
      interests: [{ topic: "caching", tags: ["redis"], resourceCount: 4, recentActivity: true }],
    });
    getStatsMock.mockResolvedValue({
      savedCount: 10,
      rediscoverClicks: 3,
      projectsStarted: 2,
      projectsCompleted: 1,
      forgottenCount: 4,
      dormantIdeas: 1,
      activationRate: 60,
      topInterests: ["redis"],
    });
  });

  it("renders MissionDetail, updates targetDate/title, and closes", () => {
    const onClose = vi.fn();
    render(<MissionDetail resource={sampleResource} onClose={onClose} />);
    const input = screen.getByDisplayValue("Consistent Hashing");
    fireEvent.change(input, { target: { value: "Consistent Hashing v2" } });
    fireEvent.blur(input);
    expect(updateResourceMock).toHaveBeenCalledWith("r1", { title: "Consistent Hashing v2" });

    const dateInput = document.querySelector('input[type="date"]') as HTMLInputElement;
    if (dateInput) {
      fireEvent.change(dateInput, { target: { value: "2026-07-01" } });
      expect(updateResourceMock).toHaveBeenCalledWith("r1", expect.objectContaining({ targetDate: expect.any(String) }));
    }

    fireEvent.click(screen.getByLabelText("Close"));
    expect(onClose).toHaveBeenCalled();
  });

  it("renders Sidebar, BrandMark, AppLoader, and SignOutButton", () => {
    render(
      <MemoryRouter initialEntries={["/library"]}>
        <Sidebar />
        <BrandMark />
        <AppLoader />
        <SignOutButton />
      </MemoryRouter>
    );
    expect(screen.getByText("Dashboard")).toBeInTheDocument();
    expect(screen.getByText("Missions")).toBeInTheDocument();
    expect(screen.getByText("General")).toBeInTheDocument();
    const sidebarBtns = document.querySelectorAll("aside button, nav button");
    sidebarBtns.forEach((b) => fireEvent.click(b));
  });

  it("renders InterestMap and StatsPanel from API", async () => {
    render(
      <div>
        <InterestMap />
        <StatsPanel />
      </div>
    );
    await waitFor(() => expect(screen.getByText("caching")).toBeInTheDocument());
    await waitFor(() => expect(screen.getByText("60%")).toBeInTheDocument());
  });

  it("renders MissionCard, BrokenPromiseCard, OpportunityCard, TransmissionCard, CategoryCard, WeeklyRecap, and MediaPreviews", () => {
    const onOpen = vi.fn();
    const onDismiss = vi.fn();
    render(
      <div>
        <MissionCard resource={sampleResource} onOpen={onOpen} />
        <MissionCard resource={{ ...sampleResource, id: "m-over", targetDate: new Date(Date.now() - 86_400_000).toISOString(), milestones: [{ id: "1", text: "a", completed: true }] }} onOpen={onOpen} />
        <BrokenPromiseCard resource={sampleResource} onOpen={onOpen} />
        <BrokenPromiseCard resource={{ ...sampleResource, id: "b-nodate", targetDate: undefined }} onOpen={onOpen} />
        <OpportunityCard resource={sampleResource} onOpen={onOpen} />
        <TransmissionCard resource={sampleResource} reason="Searched 3x" onOpen={onOpen} onDismiss={onDismiss} />
        <CategoryCard category={{ id: "c1", name: "Systems", order: 0, isDefault: false, normalizedName: "systems", createdAt: "", updatedAt: "" }} count={5} previews={["https://a.com/1.png"]} view="list" onOpen={onOpen} />
        <WeeklyRecap recap={{ newSavesThisWeek: 3, reviewedThisWeek: 1, projectsStarted: 1, projectsCompleted: 0, itemsGoneDormant: 0, topTagsThisWeek: ["redis"] }} />
        <WeeklyRecap recap={{ newSavesThisWeek: 0, reviewedThisWeek: 0, projectsStarted: 0, projectsCompleted: 0, itemsGoneDormant: 0, topTagsThisWeek: [] }} />
        <ResourceMediaPreview resource={sampleResource} previewUrl="https://a.com/1.png" />
        <DetailMediaPreview resource={{ ...sampleResource, type: "note", noteBody: "Hello" }} />
      </div>
    );

    expect(screen.getByText("Systems")).toBeInTheDocument();
    expect(screen.getByText(/Searched 3x/)).toBeInTheDocument();
    expect(screen.getByText(/You haven't opened Knowhere/)).toBeInTheDocument();

    // Exercise click & dismiss handlers on cards
    fireEvent.click(screen.getByText("Systems"));
    fireEvent.click(screen.getByText(/Searched 3x/));
    const cardButtons = document.querySelectorAll("button");
    cardButtons.forEach((btn) => fireEvent.click(btn));
    expect(onOpen).toHaveBeenCalled();
  });
});
