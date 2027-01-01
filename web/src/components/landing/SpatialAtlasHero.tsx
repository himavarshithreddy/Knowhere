import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDownRight,
  ArrowRight,
  FileText,
  Lock,
  NotebookPen,
  Play,
  Sparkles,
  Target,
} from "lucide-react";

type SpatialAtlasHeroProps = {
  isAuthenticated: boolean;
  onOpenAuth: () => void;
};

type ConstellationNodeId =
  | "reels"
  | "articles"
  | "notes"
  | "core"
  | "mcp"
  | "missions"
  | "vault";

const NODE_DETAILS: Record<
  ConstellationNodeId,
  { label: string; description: string; highlight: "left" | "core" | "right" }
> = {
  reels: {
    label: "Reels & YouTube",
    description:
      "Share any Instagram Reel or YouTube video in one tap. Knowhere transcribes spoken words and timestamps key quotes automatically.",
    highlight: "left",
  },
  articles: {
    label: "Links & PDFs",
    description:
      "Save articles or 25 MB PDFs from your browser or Android Share Sheet with clean summaries and instant keyword + meaning indexing.",
    highlight: "left",
  },
  notes: {
    label: "Quick Notes",
    description:
      "Jot fleeting thoughts even offline on Android; they sync silently and link to older related saves.",
    highlight: "left",
  },
  core: {
    label: "Understand & Tag",
    description:
      "Every save is transcribed, summarized by AI, auto-tagged, and organized into living clusters without manual filing.",
    highlight: "core",
  },
  mcp: {
    label: "ChatGPT & Claude (MCP)",
    description:
      "Connect Knowhere via MCP so ChatGPT and Claude pull relevant quotes and notes straight from your library during chat.",
    highlight: "right",
  },
  missions: {
    label: "Missions & Reminders",
    description:
      "Turn saves into actionable Missions with checklists, timezone-aware reminders, and a daily Android Home Widget.",
    highlight: "right",
  },
  vault: {
    label: "Private Vault & Passkeys",
    description:
      "Lock sensitive saves behind a 4-digit PIN & biometrics, hidden from widgets, notifications, and AI, inside your Passkey Coords space.",
    highlight: "right",
  },
};

const INPUT_NODES = [
  { id: "reels" as const, icon: Play, title: "Reels & YouTube", sub: "Android Share · 1s" },
  { id: "articles" as const, icon: FileText, title: "Links & PDFs", sub: "Full text & metadata" },
  { id: "notes" as const, icon: NotebookPen, title: "Quick Notes", sub: "Offline & instant" },
];

const OUTPUT_NODES = [
  { id: "mcp" as const, icon: Sparkles, title: "ChatGPT & Claude", sub: "Recall via MCP" },
  { id: "missions" as const, icon: Target, title: "Missions & Widget", sub: "Steps & smart nudges" },
  { id: "vault" as const, icon: Lock, title: "Private Vault", sub: "4-digit PIN · Passkeys" },
];

export function SpatialAtlasHero({
  isAuthenticated,
  onOpenAuth,
}: SpatialAtlasHeroProps) {
  const [selected, setSelected] = useState<ConstellationNodeId>("core");
  const activeDetail = NODE_DETAILS[selected];

  return (
    <section className="atlas-hero" id="atlas" aria-labelledby="atlas-heading">
      <div className="atlas-split">
        <div className="atlas-intro">
          <p className="atlas-kicker">Your Second Brain</p>
          <h1 id="atlas-heading" className="atlas-headline">
            Everything you save, <em>connected.</em>
          </h1>
          <p className="atlas-lead">
            Save Instagram Reels, YouTube videos, articles, PDFs, and notes in
            seconds. Knowhere turns spoken video into text, captures the key
            takeaways, and brings back what you need inside ChatGPT, Claude,
            your Library, widgets, and notifications.
          </p>
          <div className="atlas-cta-row">
            {isAuthenticated ? (
              <Link to="/dashboard" className="kw-btn kw-btn--primary">
                Open Your Brain <ArrowRight size={16} aria-hidden="true" />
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
            <a href="#journey" className="kw-btn kw-btn--ghost">
              How it works <ArrowDownRight size={16} aria-hidden="true" />
            </a>
          </div>
        </div>

        {/* Right-side Architectural Signal-to-Memory Constellation */}
        <div
          className="hero-constellation"
          aria-label="How Knowhere transforms captures into connected recall"
        >
          <div className="hc-col-labels" aria-hidden="true">
            <span className="hc-col-label">Capture</span>
            <span className="hc-col-label">Surface &amp; Protect</span>
          </div>
          <div className="hc-stage">
            <svg
              className="hc-wires"
              viewBox="0 0 600 280"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              {/* Input wires into center core */}
              <path
                d="M 190 42 C 248 42, 248 140, 300 140"
                className={`hc-wire${
                  selected === "reels" || selected === "core" ? " is-lit" : ""
                }`}
              />
              <path
                d="M 190 140 L 300 140"
                className={`hc-wire${
                  selected === "articles" || selected === "core" ? " is-lit" : ""
                }`}
              />
              <path
                d="M 190 238 C 248 238, 248 140, 300 140"
                className={`hc-wire${
                  selected === "notes" || selected === "core" ? " is-lit" : ""
                }`}
              />

              {/* Output wires from center core */}
              <path
                d="M 300 140 C 352 140, 352 42, 410 42"
                className={`hc-wire is-sage${
                  selected === "mcp" || selected === "core" ? " is-lit" : ""
                }`}
              />
              <path
                d="M 300 140 L 410 140"
                className={`hc-wire is-sage${
                  selected === "missions" || selected === "core" ? " is-lit" : ""
                }`}
              />
              <path
                d="M 300 140 C 352 140, 352 238, 410 238"
                className={`hc-wire is-sage${
                  selected === "vault" || selected === "core" ? " is-lit" : ""
                }`}
              />
            </svg>

            {/* Column 1: Raw Capture Signals */}
            <div className="hc-col hc-col--left">
              <span className="sr-only">Capture</span>
              {INPUT_NODES.map((node) => {
                const Icon = node.icon;
                const isSelected = selected === node.id;
                return (
                  <button
                    key={node.id}
                    type="button"
                    aria-pressed={isSelected}
                    className={`hc-node${isSelected ? " is-selected" : ""}`}
                    onClick={() => setSelected(node.id)}
                  >
                    <span className="hc-node-icon" aria-hidden="true">
                      <Icon size={14} />
                    </span>
                    <span className="hc-node-text">
                      <strong>{node.title}</strong>
                      <span>{node.sub}</span>
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Column 2: Central Understanding Prism */}
            <div className="hc-col hc-col--center">
              <button
                type="button"
                aria-pressed={selected === "core"}
                className={`hc-core${selected === "core" ? " is-selected" : ""}`}
                onClick={() => setSelected("core")}
              >
                <span className="hc-core-ring" aria-hidden="true" />
                <span className="hc-core-kicker">Understand</span>
                <strong className="hc-core-title">
                  Knowhere<span className="hc-core-dot" aria-hidden="true" />
                </strong>
                <span className="hc-core-tags">
                  Transcription · AI Summary · Tagging
                </span>
              </button>
            </div>

            {/* Column 3: Recall & Action Destinations */}
            <div className="hc-col hc-col--right">
              <span className="sr-only">Surface &amp; Protect</span>
              {OUTPUT_NODES.map((node) => {
                const Icon = node.icon;
                const isSelected = selected === node.id;
                return (
                  <button
                    key={node.id}
                    type="button"
                    aria-pressed={isSelected}
                    className={`hc-node hc-node--output${isSelected ? " is-selected" : ""}`}
                    onClick={() => setSelected(node.id)}
                  >
                    <span className="hc-node-icon" aria-hidden="true">
                      <Icon size={14} />
                    </span>
                    <span className="hc-node-text">
                      <strong>{node.title}</strong>
                      <span>{node.sub}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="hc-caption" aria-live="polite">
            <span className="hc-caption-tag">{activeDetail.label}</span>
            <p>{activeDetail.description}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
