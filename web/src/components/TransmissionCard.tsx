import { motion } from "framer-motion";
import { CheckCircle, Clock, X } from "lucide-react";
import type { Resource } from "@knowhere/shared";
import { resourceDisplayTitle, relativeDate } from "../lib/utils";
import { IntentBadge } from "./IntentBadge";
import { useData } from "../contexts/DataContext";

type Props = {
  resource: Resource;
  reason: string;
  onOpen: () => void;
  onDismiss: () => void;
};

export function TransmissionCard({ resource, reason, onOpen, onDismiss }: Props) {
  const { updateResource } = useData();

  const handleReviewed = (e: React.MouseEvent) => {
    e.stopPropagation();
    updateResource(resource.id, { actionStatus: "reviewed" });
  };

  const handleDismiss = (e: React.MouseEvent) => {
    e.stopPropagation();
    onDismiss();
  };

  return (
    <motion.div 
      className="transmission-card interactive" 
      onClick={onOpen}
      whileHover={{ y: -2 }}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      style={{
        background: "linear-gradient(145deg, color-mix(in srgb, var(--accent) 8%, var(--panel-bg)) 0%, var(--panel-elevated) 100%)",
        backdropFilter: "var(--panel-blur)",
        border: "1px solid color-mix(in srgb, var(--accent) 28%, var(--line))",
        borderRadius: "var(--radius-lg)",
        padding: "20px",
        position: "relative",
        overflow: "hidden",
        boxShadow: "var(--shadow-panel)"
      }}
    >
      <div style={{ position: "absolute", top: -50, right: -50, width: 110, height: 110, background: "color-mix(in srgb, var(--accent) 16%, transparent)", filter: "blur(42px)", borderRadius: "50%", pointerEvents: "none" }} />
      
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "12px", position: "relative", zIndex: 1 }}>
        <div>
          <IntentBadge intent={resource.intentType} />
          <span className="hud-meta" style={{ display: "inline-flex", alignItems: "center", gap: "4px", marginLeft: "12px" }}>
            <Clock size={12} /> Saved {relativeDate(resource.createdAt)}
          </span>
        </div>
        <button className="icon-button" onClick={handleDismiss} aria-label="Dismiss" style={{ background: "var(--panel-inner)", border: "1px solid var(--line)" }}>
          <X size={16} />
        </button>
      </div>
      
      <h3 style={{ fontSize: "17px", color: "var(--text)", margin: "0 0 8px 0", position: "relative", zIndex: 1 }}>
        {resourceDisplayTitle(resource)}
      </h3>
      
      <p style={{ color: "var(--muted)", fontSize: "13.5px", lineHeight: 1.5, margin: "0 0 16px 0", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", position: "relative", zIndex: 1 }}>
        {reason}
      </p>

      <div style={{ display: "flex", gap: "8px", position: "relative", zIndex: 1 }}>
        <button className="button primary" onClick={handleReviewed} style={{ padding: "6px 12px", fontSize: "13px", height: "auto" }}>
          <CheckCircle size={14} /> Mark Reviewed
        </button>
      </div>
    </motion.div>
  );
}
