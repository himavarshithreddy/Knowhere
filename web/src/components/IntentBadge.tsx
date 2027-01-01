import type { IntentType } from "@knowhere/shared";
import { BookOpen, Rocket, Lightbulb, Target } from "lucide-react";

type Props = {
  intent: IntentType;
  className?: string;
  onClick?: () => void;
};

const intentConfig: Record<string, { label: string; bg: string; color: string; border: string; icon: React.ReactNode }> = {
  knowledge: { label: "Knowledge", bg: "var(--panel-inner)", color: "var(--muted)", border: "var(--line)", icon: <BookOpen size={12} /> },
  project: { label: "Project", bg: "color-mix(in srgb, var(--accent) 13%, transparent)", color: "var(--accent)", border: "color-mix(in srgb, var(--accent) 30%, transparent)", icon: <Rocket size={12} /> },
  idea: { label: "Idea", bg: "color-mix(in srgb, var(--accent-strong) 12%, transparent)", color: "var(--accent-strong)", border: "color-mix(in srgb, var(--accent-strong) 28%, transparent)", icon: <Lightbulb size={12} /> },
  goal: { label: "Goal", bg: "color-mix(in srgb, var(--brand) 14%, transparent)", color: "var(--brand)", border: "color-mix(in srgb, var(--brand) 30%, transparent)", icon: <Target size={12} /> }
};

export function IntentBadge({ intent, className = "", onClick }: Props) {
  if (intent === "unclassified") return null;
  const config = intentConfig[intent] || intentConfig.knowledge;
  
  return (
    <span 
      onClick={onClick}
      className={`intent-badge ${onClick ? "interactive" : ""} ${className}`}
      style={{
        backgroundColor: "transparent",
        color: config.color,
        border: `1px solid ${config.border}`,
        display: "inline-flex",
        alignItems: "center",
        gap: "5px",
        padding: "2px 7px",
        borderRadius: "var(--radius-xs)",
        fontFamily: "var(--font-mono)",
        fontSize: "11px",
        fontWeight: 500,
        whiteSpace: "nowrap",
        cursor: onClick ? "pointer" : "inherit"
      }}
    >
      <span style={{ display: "inline-flex", alignItems: "center" }}>{config.icon}</span>
      {config.label}
    </span>
  );
}

