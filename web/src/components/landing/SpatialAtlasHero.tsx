import { useRef } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(ScrollTrigger, useGSAP);

type SpatialAtlasHeroProps = {
  isAuthenticated: boolean;
  onOpenAuth: () => void;
};

export function SpatialAtlasHero({
  isAuthenticated,
  onOpenAuth,
}: SpatialAtlasHeroProps) {
  const heroRef = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add("(prefers-reduced-motion: no-preference)", () => {
        // Staged entrance choreography (transforms & opacity only)
        const tl = gsap.timeline({
          defaults: { ease: "power3.out" },
        });

        tl.fromTo(
          ".kw-hero-line-inner",
          { y: 28, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.72, stagger: 0.11, clearProps: "transform" }
        )
          .fromTo(
            ".kw-hero-lead > span",
            { y: 14, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.56, stagger: 0.09, clearProps: "transform" },
            "-=0.42"
          )
          .fromTo(
            ".kw-hero-actions",
            { y: 10, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.48, clearProps: "transform" },
            "-=0.34"
          );

        // Subtle scroll-linked departure into the 4-stage product journey
        gsap.to(".kw-hero-inner", {
          y: -44,
          opacity: 0.18,
          scale: 0.985,
          ease: "none",
          scrollTrigger: {
            trigger: heroRef.current,
            start: "top top",
            end: "bottom top",
            scrub: 0.8,
          },
        });
      });

      mm.add("(prefers-reduced-motion: reduce)", () => {
        gsap.set(
          [".kw-hero-line-inner", ".kw-hero-lead > span", ".kw-hero-actions", ".kw-hero-inner"],
          { opacity: 1, y: 0, scale: 1 }
        );
      });

      return () => mm.revert();
    },
    { scope: heroRef }
  );

  const handlePointerMove = (event: React.PointerEvent<HTMLElement>) => {
    const el = heroRef.current;
    if (!el || event.pointerType !== "mouse") return;
    const rect = el.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 100;
    const y = ((event.clientY - rect.top) / rect.height) * 100;
    el.style.setProperty("--mx", `${x.toFixed(1)}%`);
    el.style.setProperty("--my", `${y.toFixed(1)}%`);
  };

  return (
    <section
      ref={heroRef}
      className="kw-hero"
      id="atlas"
      aria-labelledby="atlas-heading"
      onPointerMove={handlePointerMove}
    >
      <div className="kw-hero-inner">
        <h1 id="atlas-heading" className="kw-hero-title">
          <span className="kw-hero-line">
            <span className="kw-hero-line-inner">Your mind moves on.</span>
          </span>
          <span className="kw-hero-line">
            <span className="kw-hero-line-inner">
              <em>Knowhere</em> keeps it.
            </span>
          </span>
        </h1>

        <p className="kw-hero-lead">
          <span>
            Share straight from Instagram or YouTube, or save articles, PDFs,
            and notes.
          </span>
          <span>
            Spoken audio gets transcribed and summarized—then brought back right
            inside ChatGPT, Claude, your Library, Widgets, and Notifications.
          </span>
        </p>

        <div className="kw-hero-actions">
          {isAuthenticated ? (
            <Link to="/dashboard" className="kw-btn kw-btn--primary">
              Open Library <ArrowRight size={16} aria-hidden="true" />
            </Link>
          ) : (
            <button
              type="button"
              className="kw-btn kw-btn--primary"
              onClick={onOpenAuth}
            >
              Enter Knowhere <ArrowRight size={16} aria-hidden="true" />
            </button>
          )}
          <a href="#journey" className="kw-text-link">
            See how it works
          </a>
        </div>
      </div>
    </section>
  );
}
