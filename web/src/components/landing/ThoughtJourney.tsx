import { useRef } from "react";
import {
  ArrowRight,
  AudioLines,
  Bell,
  BookOpen,
  Compass,
  FileText,
  Film,
  FolderKanban,
  Globe,
  LayoutGrid,
  MessageSquare,
  NotebookPen,
  Play,
  Sparkles,
} from "lucide-react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(ScrollTrigger, useGSAP);

const STAGES = [
  {
    id: "capture",
    label: "Capture",
    subtitle: "Bring anything in",
    tone: "amber" as const,
    items: [
      { icon: Film, text: "Instagram Reels" },
      { icon: Play, text: "YouTube videos" },
      { icon: Globe, text: "Articles & websites" },
      { icon: FileText, text: "PDFs" },
      { icon: NotebookPen, text: "Notes & ideas" },
    ],
  },
  {
    id: "understand",
    label: "Understand",
    subtitle: "Read & distilled",
    tone: "amber" as const,
    items: [
      { icon: AudioLines, text: "Spoken-word transcripts" },
      { icon: Sparkles, text: "Clear, concise summaries" },
      { icon: FileText, text: "Key takeaways extracted" },
      { icon: FolderKanban, text: "Organized by topic" },
    ],
  },
  {
    id: "rediscover",
    label: "Rediscover",
    subtitle: "Returned in context",
    tone: "sage" as const,
    items: [
      { icon: Compass, text: "Search by quote or topic" },
      { icon: BookOpen, text: "Related saves connected" },
      { icon: Sparkles, text: "Rediscovered when relevant" },
    ],
  },
  {
    id: "access",
    label: "Access",
    subtitle: "Everywhere you work",
    tone: "sage" as const,
    items: [
      { icon: MessageSquare, text: "ChatGPT" },
      { icon: Sparkles, text: "Claude" },
      { icon: BookOpen, text: "Library" },
      { icon: LayoutGrid, text: "Widgets" },
      { icon: Bell, text: "Notifications" },
    ],
  },
];

export function ThoughtJourney() {
  const sectionRef = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const tl = gsap.timeline({
          defaults: { ease: "power3.out" },
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top 80%",
            once: true,
          },
        });

        tl.fromTo(
          ".kw-flow-rail",
          { scaleX: 0, transformOrigin: "left center" },
          { scaleX: 1, duration: 0.65, stagger: 0.12 }
        ).fromTo(
          ".kw-flow-stage",
          { y: 16, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.55, stagger: 0.09, clearProps: "transform" },
          "-=0.72"
        );
      });

      mm.add("(prefers-reduced-motion: reduce)", () => {
        gsap.set([".kw-flow-rail", ".kw-flow-stage"], {
          opacity: 1,
          y: 0,
          scaleX: 1,
        });
      });

      return () => mm.revert();
    },
    { scope: sectionRef }
  );

  return (
    <section
      ref={sectionRef}
      className="kw-band kw-flow-band"
      id="journey"
      aria-labelledby="journey-heading"
    >
      <div className="kw-flow-head">
        <h2 id="journey-heading" className="kw-display-h2">
          From a fleeting save to <em>something useful.</em>
        </h2>
        <p className="kw-band-lead">
          Share directly from the Instagram or YouTube app on Android—tap Share,
          pick Knowhere, no copying links. From there, every save is
          transcribed, linked to related ideas, and kept ready where you work.
        </p>
      </div>

      <div className="kw-flow-track" aria-label="Knowhere product journey">
        {STAGES.map((stage, idx) => (
          <div
            key={stage.id}
            className={`kw-flow-stage kw-flow-stage--${stage.tone}`}
          >
            <div className="kw-flow-stage-head">
              <div className="kw-flow-node-row">
                <span className="kw-flow-dot" aria-hidden="true" />
                <span className="kw-flow-rail" aria-hidden="true" />
                {idx < STAGES.length - 1 && (
                  <ArrowRight
                    size={14}
                    className="kw-flow-arrow"
                    aria-hidden="true"
                  />
                )}
              </div>
              <h3 className="kw-flow-title">{stage.label}</h3>
              <p className="kw-flow-sub">{stage.subtitle}</p>
            </div>

            <ul className="kw-flow-list">
              {stage.items.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.text} className="kw-flow-item">
                    <Icon size={15} className="kw-flow-icon" aria-hidden="true" />
                    <span>{item.text}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
