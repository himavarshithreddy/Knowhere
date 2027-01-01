import { useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";

/**
 * Custom futuristic cursor — a sleek spaceship-arrow SVG that
 * follows the mouse instantly with smooth state transitions.
 */
export function CustomCursor() {
  const dotRef = useRef<SVGSVGElement>(null);
  const pos = useRef({ x: -100, y: -100 });
  const visible = useRef(false);
  const hovering = useRef(false);

  const isInteractive = useCallback((el: Element | null): boolean => {
    if (!el) return false;
    const tag = el.tagName.toLowerCase();
    if (["a", "button", "input", "textarea", "select", "label"].includes(tag)) return true;
    const style = window.getComputedStyle(el);
    if (style.cursor === "pointer") return true;
    if (el.getAttribute("role") === "button") return true;
    if (el.closest("a, button, [role='button'], label")) return true;
    return false;
  }, []);

  useEffect(() => {
    const isTouchDevice =
      !window.matchMedia("(pointer: fine)").matches ||
      ("ontouchstart" in window && navigator.maxTouchPoints > 0 && window.innerWidth < 1024);
    if (isTouchDevice) return;

    const dot = dotRef.current;
    if (!dot) return;

    const onMouseMove = (e: MouseEvent) => {
      pos.current = { x: e.clientX, y: e.clientY };
      if (!visible.current) {
        visible.current = true;
        dot.style.opacity = "1";
      }
      dot.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;

      const target = document.elementFromPoint(e.clientX, e.clientY);
      const isHover = isInteractive(target);
      if (isHover !== hovering.current) {
        hovering.current = isHover;
        dot.classList.toggle("cursor-ship--hover", isHover);
      }
    };

    const onMouseDown = () => dot.classList.add("cursor-ship--click");
    const onMouseUp = () => dot.classList.remove("cursor-ship--click");
    const onMouseLeave = () => { visible.current = false; dot.style.opacity = "0"; };
    const onMouseEnter = () => { visible.current = true; dot.style.opacity = "1"; };

    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("mouseup", onMouseUp);
    document.documentElement.addEventListener("mouseleave", onMouseLeave);
    document.documentElement.addEventListener("mouseenter", onMouseEnter);
    document.documentElement.classList.add("custom-cursor-active");

    return () => {
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("mouseup", onMouseUp);
      document.documentElement.removeEventListener("mouseleave", onMouseLeave);
      document.documentElement.removeEventListener("mouseenter", onMouseEnter);
      document.documentElement.classList.remove("custom-cursor-active");
    };
  }, [isInteractive]);

  const cursorSvg = (
    <svg
      ref={dotRef}
      className="cursor-ship"
      viewBox="0 0 20 24"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M2.5 2.2L17.2 11.4L10.3 13.3L7.2 19.8L2.5 2.2Z"
        fill="currentColor"
        stroke="var(--bg)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );

  return typeof document !== "undefined" ? createPortal(cursorSvg, document.body) : cursorSvg;
}
