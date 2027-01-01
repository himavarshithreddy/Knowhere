import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { BrandMark } from "../BrandMark";

type AuthModalProps = {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
};

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

function isElementVisible(el: HTMLElement, boundary: HTMLElement): boolean {
  let current: HTMLElement | null = el;
  while (current) {
    if (
      current.hasAttribute("hidden") ||
      current.getAttribute("aria-hidden") === "true"
    ) {
      return false;
    }
    const style = window.getComputedStyle(current);
    if (style.display === "none" || style.visibility === "hidden") {
      return false;
    }
    if (current === boundary) break;
    current = current.parentElement;
  }
  return true;
}

function getFocusableElements(panel: HTMLElement): HTMLElement[] {
  return Array.from(
    panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
  ).filter((el) => isElementVisible(el, panel));
}

function resolveOpenerElement(): HTMLElement | null {
  if (typeof document === "undefined") return null;
  const active = document.activeElement as HTMLElement | null;
  if (active && active.closest("#landing-mobile-nav")) {
    return document.querySelector<HTMLElement>(".kw-menu-toggle") ?? active;
  }
  return active;
}

export function AuthModal({ open, onClose, children }: AuthModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const prevOpenRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Capture opener synchronously during render before commit/autoFocus runs
  if (open && !prevOpenRef.current && !openerRef.current) {
    openerRef.current = resolveOpenerElement();
  }

  useEffect(() => {
    if (!open) {
      if (prevOpenRef.current) {
        prevOpenRef.current = false;
        const target = openerRef.current;
        openerRef.current = null;
        if (target && typeof target.focus === "function" && target.isConnected) {
          target.focus();
        } else {
          const fallbackToggle =
            document.querySelector<HTMLElement>(".kw-menu-toggle");
          if (
            fallbackToggle &&
            fallbackToggle.isConnected &&
            window.getComputedStyle(fallbackToggle).display !== "none"
          ) {
            fallbackToggle.focus();
          }
        }
      }
      return;
    }

    prevOpenRef.current = true;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    if (
      panelRef.current &&
      !panelRef.current.contains(document.activeElement)
    ) {
      const focusables = getFocusableElements(panelRef.current);
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        panelRef.current.focus();
      }
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;

      const focusables = getFocusableElements(panelRef.current);
      if (focusables.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;

      if (!panelRef.current.contains(active)) {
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

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  // Ensure unmount while open also restores focus cleanly
  useEffect(() => {
    return () => {
      if (prevOpenRef.current) {
        const target = openerRef.current;
        prevOpenRef.current = false;
        openerRef.current = null;
        if (target && typeof target.focus === "function" && target.isConnected) {
          target.focus();
        }
      }
    };
  }, []);

  if (!open) return null;

  return (
    <div
      className="auth-modal-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        className="auth-modal-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        tabIndex={-1}
      >
        <div className="auth-modal-head">
          <div className="auth-modal-heading-group">
            <span className="auth-modal-eyebrow">SPACE ACCESS</span>
            <h2 id="auth-modal-title" className="auth-modal-title">
              <span className="auth-modal-kicker">Enter</span>
              <BrandMark />
            </h2>
            <p className="auth-modal-subtitle">
              Passwordless access via Coords &amp; Passkey, or Google.
            </p>
          </div>
          <button
            type="button"
            className="auth-modal-close"
            onClick={onClose}
            aria-label="Close sign in dialog"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
