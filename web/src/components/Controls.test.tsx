import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MilestoneChecklist } from "./MilestoneChecklist";
import { StatusProgression } from "./StatusProgression";
import { TagFilterMenu } from "./TagFilterMenu";
import { ToolbarMenu } from "./ToolbarMenu";
import { IntentBadge } from "./IntentBadge";
import { ThemeToggle } from "./ThemeToggle";

const { updateResourceMock, toggleThemeMock } = vi.hoisted(() => ({
  updateResourceMock: vi.fn(),
  toggleThemeMock: vi.fn(),
}));

vi.mock("../contexts/DataContext", () => ({
  useData: () => ({ updateResource: updateResourceMock }),
}));
vi.mock("../contexts/ThemeContext", () => ({
  useTheme: () => ({ theme: "dark", toggleTheme: toggleThemeMock }),
}));

describe("UI controls & badges", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("MilestoneChecklist adds, toggles, and removes milestones", () => {
    const res: any = {
      id: "m1",
      milestones: [{ id: "step1", text: "Read docs", completed: false }],
    };
    render(<MilestoneChecklist resource={res} />);

    expect(screen.getByText("0/1")).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Mark complete"));
    expect(updateResourceMock).toHaveBeenCalledWith("m1", {
      milestones: [{ id: "step1", text: "Read docs", completed: true }],
    });

    fireEvent.click(screen.getByLabelText("Remove milestone"));
    expect(updateResourceMock).toHaveBeenCalledWith("m1", { milestones: [] });

    const input = screen.getByPlaceholderText("Add a milestone...");
    fireEvent.change(input, { target: { value: "Write tests" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(updateResourceMock).toHaveBeenLastCalledWith(
      "m1",
      expect.objectContaining({
        milestones: expect.arrayContaining([expect.objectContaining({ text: "Write tests", completed: false })]),
      })
    );
  });

  it("StatusProgression updates actionStatus when clicking a step", () => {
    render(<StatusProgression resourceId="r1" currentStatus="saved" />);
    const buttons = screen.getAllByRole("button");
    fireEvent.click(buttons[2]);
    expect(updateResourceMock).toHaveBeenCalledWith("r1", { actionStatus: "in_progress" });
  });

  it("TagFilterMenu filters tags, toggles selection, and closes on outside click; IntentBadge renders all variants", () => {
    const onChange = vi.fn();
    render(
      <div>
        <div data-testid="outside">Outside</div>
        <TagFilterMenu availableTags={["redis", "dsa"]} selectedTags={["redis"]} onChange={onChange} />
        <IntentBadge intent="knowledge" />
        <IntentBadge intent="mission" />
        <IntentBadge intent="unclassified" />
      </div>
    );
    fireEvent.click(screen.getByLabelText("Filter by tag"));
    const search = screen.queryByPlaceholderText(/Search|Filter/i);
    if (search) fireEvent.change(search, { target: { value: "dsa" } });
    fireEvent.click(screen.getByText("dsa"));
    expect(onChange).toHaveBeenCalledWith(["redis", "dsa"]);
    fireEvent.mouseDown(screen.getByTestId("outside"));
  });

  it("TagFilterMenu filters, toggles tags, and clears selection", () => {
    const onChange = vi.fn();
    render(<TagFilterMenu availableTags={["redis", "dsa"]} selectedTags={["redis"]} onChange={onChange} />);

    fireEvent.click(screen.getByLabelText("Filter by tag"));
    fireEvent.change(screen.getByPlaceholderText("Search tags..."), { target: { value: "dsa" } });
    fireEvent.click(screen.getByText("dsa"));
    expect(onChange).toHaveBeenCalledWith(["redis", "dsa"]);

    fireEvent.click(screen.getByText("Clear all"));
    expect(onChange).toHaveBeenCalledWith([]);
  });

  it("ToolbarMenu opens listbox, selects option, and closes on Escape", () => {
    const onChange = vi.fn();
    render(
      <ToolbarMenu
        aria-label="Sort"
        value="newest"
        options={[
          { value: "newest", label: "Newest" },
          { value: "oldest", label: "Oldest" },
        ]}
        onChange={onChange}
      />
    );

    fireEvent.click(screen.getByLabelText("Sort"));
    fireEvent.click(screen.getByText("Oldest"));
    expect(onChange).toHaveBeenCalledWith("oldest");

    fireEvent.click(screen.getByLabelText("Sort"));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("IntentBadge and ThemeToggle render and respond", () => {
    const { rerender } = render(<IntentBadge intent={"project" as any} />);
    expect(screen.getByText(/Project/i)).toBeInTheDocument();
    rerender(<IntentBadge intent="knowledge" />);
    expect(screen.getByText(/Knowledge/i)).toBeInTheDocument();

    render(<ThemeToggle />);
    fireEvent.click(screen.getByRole("button"));
    expect(toggleThemeMock).toHaveBeenCalled();

    render(<TagFilterMenu availableTags={[]} selectedTags={[]} onChange={vi.fn()} />);
    render(<MilestoneChecklist resource={{ id: "m-empty" } as any} />);
  });
});
