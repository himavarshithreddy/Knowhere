import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { MemoryRouter, Link } from "react-router-dom";
import { AuthModal } from "./landing/AuthModal";
import { CosmicFooter } from "./landing/CosmicFooter";
import { CosmicScene } from "./landing/CosmicScene";
import { MomentumStream } from "./landing/MomentumStream";
import { RecallStudio } from "./landing/RecallStudio";
import { SanctuarySection } from "./landing/SanctuarySection";
import { SpatialAtlasHero } from "./landing/SpatialAtlasHero";
import { ThoughtJourney } from "./landing/ThoughtJourney";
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
    document.body.style.overflow = "";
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

  it("renders all reimagined spatial sections and interactive controls", () => {
    const onOpenAuth = vi.fn();
    render(
      <MemoryRouter>
        <SpatialAtlasHero isAuthenticated={false} onOpenAuth={onOpenAuth} />
        <ThoughtJourney />
        <RecallStudio />
        <MomentumStream />
        <SanctuarySection />
        <CosmicFooter isAuthenticated={false} onOpenAuth={onOpenAuth} />
        <AuthModal open={true} onClose={vi.fn()}>
          <span>AuthForm</span>
        </AuthModal>
      </MemoryRouter>
    );

    // Hero live thought pin
    const pinInput = screen.getByLabelText("Drop a thought onto the map");
    fireEvent.change(pinInput, { target: { value: "Design systems age well with clear rules" } });
    fireEvent.click(screen.getByRole("button", { name: "Pin thought to map" }));
    expect(screen.getByText(/Captured live/i)).toBeInTheDocument();

    // Journey beats morphing
    fireEvent.click(screen.getByRole("tab", { name: /Understands every video/i }));
    expect(screen.getByText(/Step 02 · Spoken Transcript/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: /Connects across time/i }));
    expect(screen.getByText(/Step 03 · Auto-Linked/i)).toBeInTheDocument();

    // Recall Studio search + AI switch
    fireEvent.click(screen.getByRole("button", { name: "kyoto" }));
    expect(screen.getAllByText("Kyoto Morning Coffee").length).toBeGreaterThanOrEqual(1);
    fireEvent.click(screen.getByRole("tab", { name: "ChatGPT" }));
    expect(screen.getByText(/Kyoto coffee spot I saved/i)).toBeInTheDocument();

    // Momentum & Sanctuary toggles
    fireEvent.click(screen.getByRole("button", { name: "Open Memory" }));
    expect(screen.getByText(/Marked helpful/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Preview Unlocked/i }));
    expect(screen.getByText(/2027 Private Reflections/i)).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: /Enter Knowhere/i })[0]);
    expect(onOpenAuth).toHaveBeenCalled();
  });

  it("SpatialAtlasHero filters nodes, jumps via connections, and handles authenticated CTA", () => {
    const onOpenAuth = vi.fn();
    const { rerender } = render(
      <MemoryRouter>
        <SpatialAtlasHero isAuthenticated={false} onOpenAuth={onOpenAuth} />
      </MemoryRouter>
    );

    const missionsFilter = screen.getByRole("button", { name: "Missions" });
    fireEvent.click(missionsFilter);
    expect(missionsFilter).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText(/Active Mission · Reminder Tonight/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /→ Editorial Grid Study/i }));
    expect(screen.getByText(/Personal Note · Last week/i)).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <SpatialAtlasHero isAuthenticated={true} onOpenAuth={onOpenAuth} />
      </MemoryRouter>
    );
    expect(screen.getByRole("link", { name: /Open Your Brain/i })).toHaveAttribute("href", "/dashboard");
  });

  it("MomentumStream toggles mission steps and reminder options, and CosmicFooter passes prefill Coords", () => {
    const onOpenAuth = vi.fn();
    const { rerender } = render(
      <MemoryRouter>
        <MomentumStream />
        <CosmicFooter isAuthenticated={false} onOpenAuth={onOpenAuth} />
      </MemoryRouter>
    );

    const step3 = screen.getByRole("button", { name: /Publish updated studio site/i });
    fireEvent.click(step3);
    expect(screen.getByText("Active Mission · 3/3 steps")).toBeInTheDocument();

    const tomorrowBtn = screen.getByRole("button", { name: "Tomorrow · 11 AM" });
    fireEvent.click(tomorrowBtn);
    expect(tomorrowBtn).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(screen.getByRole("button", { name: "KX-4821" }));
    expect(onOpenAuth).toHaveBeenCalledWith("KX-4821");

    rerender(
      <MemoryRouter>
        <CosmicFooter isAuthenticated={true} onOpenAuth={onOpenAuth} />
      </MemoryRouter>
    );
    expect(screen.getByRole("link", { name: /Open Your Brain/i })).toHaveAttribute("href", "/dashboard");
  });

  it("EnterPageChrome variant='landing' manages mobile drawer open, auto-close, Escape focus restoration, and Tab trap", () => {
    const onAction = vi.fn();
    render(
      <MemoryRouter>
        <EnterPageChrome
          variant="landing"
          nav={
            <>
              <a href="#capture">Capture</a>
              <a href="#recall">AI Recall</a>
            </>
          }
          action={
            <button type="button" onClick={onAction}>
              Enter Knowhere
            </button>
          }
          mobileFooter={<Link to="/recover">Recover Coords</Link>}
        >
          <div>LandingBody</div>
        </EnterPageChrome>
      </MemoryRouter>
    );

    const toggle = screen.getByRole("button", { name: "Toggle navigation menu" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-controls", "landing-mobile-nav");

    // Open drawer
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    const drawer = screen.getByRole("dialog", { name: "Navigation menu" });
    expect(drawer.contains(document.activeElement)).toBe(true);

    // Tab trap wrapping inside drawer
    const recoverLink = within(drawer).getByRole("link", { name: "Recover Coords" });
    recoverLink.focus();
    fireEvent.keyDown(window, { key: "Tab" });
    expect(drawer.contains(document.activeElement)).toBe(true);

    const brandHome = within(drawer).getByRole("link", { name: "Knowhere home" });
    brandHome.focus();
    fireEvent.keyDown(window, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(recoverLink);

    // Auto-close on clicking drawer nav link
    fireEvent.click(within(drawer).getByRole("link", { name: "Capture" }));
    expect(screen.queryByRole("dialog", { name: "Navigation menu" })).not.toBeInTheDocument();

    // Open again and auto-close on CTA button click
    fireEvent.click(toggle);
    const drawerAfterReopen = screen.getByRole("dialog", { name: "Navigation menu" });
    fireEvent.click(within(drawerAfterReopen).getByRole("button", { name: "Enter Knowhere" }));
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog", { name: "Navigation menu" })).not.toBeInTheDocument();

    // Open again and close on Escape -> restores focus to toggle button
    fireEvent.click(toggle);
    expect(screen.getByRole("dialog", { name: "Navigation menu" })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Navigation menu" })).not.toBeInTheDocument();
    expect(document.activeElement).toBe(toggle);

    // Open again and close on backdrop click
    fireEvent.click(toggle);
    const backdrop = document.querySelector(".kw-drawer-backdrop") as HTMLElement;
    fireEvent.click(backdrop);
    expect(screen.queryByRole("dialog", { name: "Navigation menu" })).not.toBeInTheDocument();

    // Open again and close on desktop resize
    fireEvent.click(toggle);
    expect(screen.getByRole("dialog", { name: "Navigation menu" })).toBeInTheDocument();
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1024 });
    fireEvent(window, new Event("resize"));
    expect(screen.queryByRole("dialog", { name: "Navigation menu" })).not.toBeInTheDocument();

    // Brand link click works
    fireEvent.click(screen.getByRole("link", { name: "Knowhere home" }));
    // Close button inside drawer check
    fireEvent.click(toggle);
    const reopenedDrawer = screen.getByRole("dialog", { name: "Navigation menu" });
    fireEvent.click(within(reopenedDrawer).getByRole("button", { name: "Close navigation menu" }));
    expect(screen.queryByRole("dialog", { name: "Navigation menu" })).not.toBeInTheDocument();
  });

  it("EnterPageChrome defaults to variant='auth' preserving Recover nav without mobile drawer toggle", () => {
    render(
      <MemoryRouter>
        <EnterPageChrome nav={<Link to="/">Back to enter</Link>}>
          <div>RecoverContent</div>
        </EnterPageChrome>
      </MemoryRouter>
    );

    expect(screen.getByRole("link", { name: "Back to enter" })).toHaveAttribute("href", "/");
    expect(screen.queryByRole("button", { name: "Toggle navigation menu" })).not.toBeInTheDocument();
  });

  it("AuthModal enforces dialog semantics, Tab/Shift+Tab trap in jsdom, autoFocus preservation, Escape/backdrop close, and opener focus restore", () => {
    const onClose = vi.fn();

    function ModalHarness({ open, autoFocusChild }: { open: boolean; autoFocusChild: boolean }) {
      return (
        <div>
          <button type="button">OpenerButton</button>
          <AuthModal open={open} onClose={onClose}>
            <div>
              <input aria-label="Coords" autoFocus={autoFocusChild} />
              <button type="button" hidden>
                HiddenBtn
              </button>
              <button type="button" aria-hidden="true">
                AriaHiddenBtn
              </button>
              <button type="button" style={{ display: "none" }}>
                DisplayNoneBtn
              </button>
              <button type="button">LastModalBtn</button>
            </div>
          </AuthModal>
        </div>
      );
    }

    const { rerender } = render(<ModalHarness open={false} autoFocusChild={true} />);
    const opener = screen.getByRole("button", { name: "OpenerButton" });
    opener.focus();
    expect(document.activeElement).toBe(opener);

    // Opening with autoFocus child preserves child focus instead of stealing it
    rerender(<ModalHarness open={true} autoFocusChild={true} />);
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveAttribute("aria-labelledby", "auth-modal-title");
    expect(document.body.style.overflow).toBe("hidden");

    const coordsInput = screen.getByLabelText("Coords");
    expect(document.activeElement).toBe(coordsInput);

    const closeBtn = screen.getByRole("button", { name: "Close sign in dialog" });
    const lastBtn = screen.getByRole("button", { name: "LastModalBtn" });

    // Forward Tab from last focusable wraps to first focusable (close button)
    lastBtn.focus();
    fireEvent.keyDown(window, { key: "Tab" });
    expect(document.activeElement).toBe(closeBtn);

    // Backward Shift+Tab from first focusable wraps to last visible focusable (skipping hidden/aria-hidden/display:none)
    fireEvent.keyDown(window, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(lastBtn);

    // Escape closes modal
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    // Backdrop click closes modal
    const backdrop = document.querySelector(".auth-modal-backdrop") as HTMLElement;
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(2);

    // Closing restores body overflow
    rerender(<ModalHarness open={false} autoFocusChild={true} />);
    expect(document.body.style.overflow).toBe("");

    // Opening without child autoFocus focuses first focusable inside modal and restores focus to opener on close
    opener.focus();
    expect(document.activeElement).toBe(opener);
    rerender(<ModalHarness open={true} autoFocusChild={false} />);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close sign in dialog" }));
    rerender(<ModalHarness open={false} autoFocusChild={false} />);
    expect(document.activeElement).toBe(opener);
  });

  it("AuthModal restores focus to trigger button with child autoFocus and to mobile drawer toggle when opened from #landing-mobile-nav", async () => {
    const { useState } = await import("react");

    function StatefulModalFlow() {
      const [open, setOpen] = useState(false);
      return (
        <MemoryRouter>
          <EnterPageChrome
            variant="landing"
            nav={<a href="#capture">Capture</a>}
            action={
              <button type="button" onClick={() => setOpen(true)}>
                Enter Knowhere
              </button>
            }
          >
            <button type="button" onClick={() => setOpen(true)}>
              HeroTrigger
            </button>
          </EnterPageChrome>
          <AuthModal open={open} onClose={() => setOpen(false)}>
            <input aria-label="Coords" autoFocus />
          </AuthModal>
        </MemoryRouter>
      );
    }

    render(<StatefulModalFlow />);

    // 1. Trigger from focused button with child <input autoFocus /> -> Escape restores focus to trigger
    const heroTrigger = screen.getByRole("button", { name: "HeroTrigger" });
    heroTrigger.focus();
    fireEvent.click(heroTrigger);
    const coordsInput = screen.getByLabelText("Coords");
    expect(document.activeElement).toBe(coordsInput);

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: /Enter/i })).not.toBeInTheDocument();
    expect(document.activeElement).toBe(heroTrigger);

    // 2. Trigger from #landing-mobile-nav CTA (unmounting drawer) -> Escape restores focus to .kw-menu-toggle
    const toggle = screen.getByRole("button", { name: "Toggle navigation menu" });
    fireEvent.click(toggle);
    const drawer = screen.getByRole("dialog", { name: "Navigation menu" });
    const drawerCta = within(drawer).getByRole("button", { name: "Enter Knowhere" });
    drawerCta.focus();
    fireEvent.click(drawerCta);

    expect(screen.queryByRole("dialog", { name: "Navigation menu" })).not.toBeInTheDocument();
    expect(document.activeElement).toBe(screen.getByLabelText("Coords"));

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByLabelText("Coords")).not.toBeInTheDocument();
    expect(document.activeElement).toBe(toggle);
  });

  it("CosmicScene handles undefined window.matchMedia and WebGLRenderer errors gracefully without throwing", () => {
    vi.stubGlobal("matchMedia", undefined);
    expect(() => render(<CosmicScene />)).not.toThrow();

    vi.stubGlobal(
      "matchMedia",
      vi.fn().mockReturnValue({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })
    );
    expect(() => render(<CosmicScene />)).not.toThrow();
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

  it("renders CategoryCard list & empty grid variants", () => {
    const onOpen = vi.fn();
    render(
      <div>
        <CategoryCard category={{ id: "c1", name: "Systems", order: 0, isDefault: false, normalizedName: "systems", createdAt: "", updatedAt: "" }} count={1} previews={[]} view="list" onOpen={onOpen} />
        <CategoryCard category={{ id: "c2", name: "Empty", order: 1, isDefault: false, normalizedName: "empty", createdAt: "", updatedAt: "" }} count={0} previews={[]} view="grid" onOpen={onOpen} />
      </div>
    );
    expect(screen.getByText("1 item")).toBeInTheDocument();
    expect(screen.getByText("0 items")).toBeInTheDocument();
    fireEvent.keyDown(screen.getByText("Systems").closest("article")!, { key: "Enter" });
    expect(onOpen).toHaveBeenCalled();
  });
});
