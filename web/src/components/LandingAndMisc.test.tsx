import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ClustersMap } from "./landing/ClustersMap";
import { CosmicFooter } from "./landing/CosmicFooter";
import { DiscoveriesFlow } from "./landing/DiscoveriesFlow";
import { HeroDock } from "./landing/HeroDock";
import { KnowledgeGalaxy } from "./landing/KnowledgeGalaxy";
import { MagneticButton } from "./landing/MagneticButton";
import { MemoryNebula } from "./landing/MemoryNebula";
import { MissionsControl } from "./landing/MissionsControl";
import { MouseGlow } from "./landing/MouseGlow";
import { ObservatorySearch } from "./landing/ObservatorySearch";
import { CustomCursor } from "./CustomCursor";
import { EnterPageChrome } from "./EnterPageChrome";
import { HeroLoader } from "./HeroLoader";
import { LogoPreviewModal } from "./LogoPreviewModal";
import { VaultPinInput } from "./VaultPinInput";
import { SignOutButton } from "./SignOutButton";
import { ResourceMediaPreview, DetailMediaPreview } from "./ResourceMediaPreview";
import { CategoryCard } from "./CategoryCard";
import { ToastProvider, useToast } from "../contexts/ToastContext";

const { logOutMock } = vi.hoisted(() => ({ logOutMock: vi.fn() }));
vi.mock("../contexts/AuthContext", () => ({
  useAuth: () => ({ user: { uid: "u1", authProvider: "google" }, logOut: logOutMock }),
}));
vi.mock("../contexts/ThemeContext", () => ({
  useTheme: () => ({ theme: "dark", toggleTheme: vi.fn(), setTheme: vi.fn() }),
}));

function ToastTester() {
  const { addToast } = useToast();
  return (
    <button
      type="button"
      onClick={() =>
        addToast({
          message: "Saved!",
          type: "success",
          duration: 50,
          action: { label: "Undo", onClick: vi.fn() },
          secondaryAction: { label: "Dismiss", onClick: vi.fn() },
        })
      }
    >
      TriggerToast
    </button>
  );
}

describe("Landing & Misc UI Components", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        observe = vi.fn();
        unobserve = vi.fn();
        disconnect = vi.fn();
      }
    );
    vi.stubGlobal(
      "matchMedia",
      vi.fn().mockReturnValue({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })
    );
  });

  it("renders all landing showcase sections and interactive controls", () => {
    const onEnter = vi.fn();
    render(
      <MemoryRouter>
        <MouseGlow />
        <HeroDock><span>dock</span></HeroDock>
        <DiscoveriesFlow />
        <ClustersMap />
        <MemoryNebula />
        <ObservatorySearch />
        <MissionsControl />
        <KnowledgeGalaxy />
        <CosmicFooter />
        <MagneticButton onClick={onEnter}>Launch</MagneticButton>
      </MemoryRouter>
    );

    expect(screen.getByText("Launch")).toBeInTheDocument();
    const launchBtn = screen.getByText("Launch");
    fireEvent.mouseMove(launchBtn, { clientX: 10, clientY: 10 });
    fireEvent.mouseLeave(launchBtn);
    fireEvent.click(launchBtn);
    expect(onEnter).toHaveBeenCalled();
  });

  it("renders CustomCursor, EnterPageChrome, HeroLoader, and LogoPreviewModal", () => {
    const onClose = vi.fn();
    render(
      <MemoryRouter>
        <CustomCursor />
        <EnterPageChrome>
          <div>InsideChrome</div>
        </EnterPageChrome>
        <HeroLoader />
        <LogoPreviewModal open={true} onClose={onClose} />
      </MemoryRouter>
    );

    expect(screen.getByText("InsideChrome")).toBeInTheDocument();
    fireEvent.mouseMove(window, { clientX: 50, clientY: 60 });
    fireEvent.mouseDown(window);
    fireEvent.mouseUp(window);
    fireEvent.mouseOver(screen.getByRole("button", { name: "Close preview" }));
    fireEvent.click(screen.getByRole("button", { name: "Close preview" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("handles VaultPinInput digit entry, backspace, and onComplete", () => {
    const onChange = vi.fn();
    const onComplete = vi.fn();
    const { container } = render(<VaultPinInput value="123" onChange={onChange} onComplete={onComplete} />);

    const inputs = container.querySelectorAll("input");
    expect(inputs).toHaveLength(4);
    fireEvent.change(inputs[3], { target: { value: "4" } });
    expect(onChange).toHaveBeenCalledWith("1234");
    expect(onComplete).toHaveBeenCalledWith("1234");

    fireEvent.keyDown(inputs[3], { key: "Backspace" });
    fireEvent.keyDown(inputs[1], { key: "ArrowLeft" });
    fireEvent.keyDown(inputs[1], { key: "ArrowRight" });
    fireEvent.paste(inputs[0], { clipboardData: { getData: () => "5678" } });
    expect(onChange).toHaveBeenCalledWith("5678");
    expect(onComplete).toHaveBeenCalledWith("5678");
  });

  it("covers ResourceMediaPreview & DetailMediaPreview across pdf, image, social, note, and fallback", () => {
    render(
      <div>
        <ResourceMediaPreview resource={{ ...({} as any), id: "p1", type: "pdf", title: "Spec", fileName: "spec.pdf" }} />
        <ResourceMediaPreview resource={{ ...({} as any), id: "x1", type: "link", url: "https://x.com/u/status/1", title: "Tweet", metadata: { description: "Hello X", author: "@u" } }} />
        <ResourceMediaPreview resource={{ ...({} as any), id: "l1", type: "link", url: "https://linkedin.com/posts/1", title: "LI", metadata: { description: "Hello LI" } }} />
        <ResourceMediaPreview resource={{ ...({} as any), id: "n1", type: "note", title: "Note" }} />
        <ResourceMediaPreview resource={{ ...({} as any), id: "k1", type: "link", title: "Link" }} />
        <ResourceMediaPreview resource={{ ...({} as any), id: "f1", type: "image", title: "Img" }} />
        <DetailMediaPreview resource={{ ...({} as any), id: "dp1", type: "pdf", title: "Spec", downloadUrl: "https://a.com/s.pdf", fileName: "s.pdf" }} />
        <DetailMediaPreview resource={{ ...({} as any), id: "di1", type: "image", title: "Photo", downloadUrl: "https://a.com/p.png" }} />
        <DetailMediaPreview resource={{ ...({} as any), id: "dl1", type: "link", title: "Article", url: "https://redis.io", metadata: { image: "https://redis.io/og.png", siteName: "Redis" } }} />
      </div>
    );
    expect(screen.getByText("Open PDF")).toBeInTheDocument();
    expect(screen.getByAltText("Photo")).toBeInTheDocument();
  });

  it("handles SignOutButton confirmation flow", async () => {
    logOutMock.mockResolvedValueOnce(undefined);
    render(
      <div>
        <SignOutButton />
        <SignOutButton variant="icon" />
      </div>
    );
    const triggers = screen.getAllByRole("button", { name: /Sign out/i });
    fireEvent.click(triggers[0]);
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(triggers[1]);
    const confirmBtns = screen.queryAllByText(/Sign out/i, { selector: "button.danger, button.primary" });
    if (confirmBtns[0]) fireEvent.click(confirmBtns[0]);
  });

  it("renders and dismisses toasts via ToastProvider", () => {
    render(
      <ToastProvider>
        <ToastTester />
      </ToastProvider>
    );
    fireEvent.click(screen.getByText("TriggerToast"));
    expect(screen.getByText("Saved!")).toBeInTheDocument();
    const closeBtn = document.querySelector(".toast-close, .toast button[aria-label]");
    if (closeBtn) fireEvent.click(closeBtn);
    fireEvent.click(screen.getByText("Undo"));
  });

  it("renders CategoryCard list & empty grid variants and advances ObservatorySearch animation timers", () => {
    vi.useFakeTimers();
    const onOpen = vi.fn();
    render(
      <div>
        <CategoryCard category={{ id: "c1", name: "Systems", order: 0, isDefault: false, normalizedName: "systems", createdAt: "", updatedAt: "" }} count={1} previews={[]} view="list" onOpen={onOpen} />
        <CategoryCard category={{ id: "c2", name: "Empty", order: 1, isDefault: false, normalizedName: "empty", createdAt: "", updatedAt: "" }} count={0} previews={[]} view="grid" onOpen={onOpen} />
        <ObservatorySearch />
      </div>
    );
    expect(screen.getByText("1 item")).toBeInTheDocument();
    expect(screen.getByText("0 items")).toBeInTheDocument();
    fireEvent.keyDown(screen.getByText("Systems").closest("article")!, { key: "Enter" });
    expect(onOpen).toHaveBeenCalled();

    vi.advanceTimersByTime(4500);
    vi.useRealTimers();
  });
});
