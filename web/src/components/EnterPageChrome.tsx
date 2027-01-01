import {
  type ReactNode,
  type MouseEvent,
  useState,
  useEffect,
  useRef,
} from "react";
import { useNavigate } from "react-router-dom";
import { Menu, X } from "lucide-react";
import { BrandMark } from "./BrandMark";
import { ThemeToggle } from "./ThemeToggle";

type EnterPageChromeProps = {
  children: ReactNode;
  nav?: ReactNode;
  action?: ReactNode;
  variant?: "landing" | "auth";
  mobileFooter?: ReactNode;
};

const DRAWER_FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function EnterPageChrome({
  children,
  nav,
  action,
  variant = "auth",
  mobileFooter,
}: EnterPageChromeProps) {
  const navigate = useNavigate();
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuToggleRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const wasOpenRef = useRef(false);
  const isLanding = variant === "landing";

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 10);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    if (!isLanding || !mobileOpen) {
      if (wasOpenRef.current) {
        wasOpenRef.current = false;
        const authModalOpen = Boolean(
          document.querySelector(".auth-modal-panel")
        );
        if (!authModalOpen && menuToggleRef.current?.isConnected) {
          menuToggleRef.current.focus();
        }
      }
      return;
    }

    wasOpenRef.current = true;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    if (drawerRef.current) {
      const focusables = Array.from(
        drawerRef.current.querySelectorAll<HTMLElement>(
          DRAWER_FOCUSABLE_SELECTOR
        )
      );
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        drawerRef.current.focus();
      }
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
        return;
      }
      if (event.key !== "Tab" || !drawerRef.current) return;

      const focusables = Array.from(
        drawerRef.current.querySelectorAll<HTMLElement>(
          DRAWER_FOCUSABLE_SELECTOR
        )
      );
      if (focusables.length === 0) return;

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;

      if (!drawerRef.current.contains(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    const onResize = () => {
      if (window.innerWidth > 900) {
        setMobileOpen(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onResize);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onResize);
    };
  }, [isLanding, mobileOpen]);

  const refreshHome = (event: MouseEvent) => {
    event.preventDefault();
    navigate("/");
  };

  return (
    <div
      className={
        isLanding ? "enter-page landing-page-chrome" : "enter-page"
      }
    >
      <header
        className={`enter-header${isLanding ? " landing-header" : ""}${
          isScrolled ? " is-scrolled" : ""
        }`}
      >
        <a
          href="/"
          className="enter-header-brand"
          onClick={refreshHome}
          aria-label="Knowhere home"
        >
          <BrandMark />
        </a>
        {nav && (
          <nav className="enter-nav" aria-label="Primary">
            {nav}
          </nav>
        )}
        <div className="enter-header-actions">
          <ThemeToggle variant={isLanding ? "header" : "icon"} />
          {action}
          {isLanding && (
            <button
              ref={menuToggleRef}
              type="button"
              className="kw-menu-toggle"
              aria-expanded={mobileOpen}
              aria-controls="landing-mobile-nav"
              aria-label="Toggle navigation menu"
              onClick={() => setMobileOpen((prev) => !prev)}
            >
              {mobileOpen ? (
                <X size={20} aria-hidden="true" />
              ) : (
                <Menu size={20} aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </header>

      {isLanding && mobileOpen && (
        <div
          className="kw-drawer-backdrop"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setMobileOpen(false);
            }
          }}
        >
          <div
            ref={drawerRef}
            id="landing-mobile-nav"
            className="kw-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            tabIndex={-1}
            onClick={(event) => {
              const target = event.target as HTMLElement | null;
              if (target?.closest("a, button")) {
                setMobileOpen(false);
              }
            }}
          >
            <div className="kw-drawer-head">
              <a
                href="/"
                className="enter-header-brand"
                onClick={refreshHome}
                aria-label="Knowhere home"
              >
                <BrandMark />
              </a>
              <button
                type="button"
                className="kw-drawer-close"
                aria-label="Close navigation menu"
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>

            {nav && (
              <nav className="kw-drawer-nav" aria-label="Mobile navigation">
                {nav}
              </nav>
            )}

            {action && <div className="kw-drawer-action">{action}</div>}
            {mobileFooter && (
              <div className="kw-drawer-footer">{mobileFooter}</div>
            )}
          </div>
        </div>
      )}

      {children}
    </div>
  );
}
