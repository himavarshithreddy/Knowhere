import { motion } from "framer-motion";
import { Activity, TrendingUp, TrendingDown, Target, Brain, Sparkles, AlertCircle, ArrowUp, ArrowDown, Minus } from "lucide-react";

export type IntelligenceData = {
  summary: string;
  keyMetrics: { label: string; value: string; trend: string; trendDirection: "up" | "down" | "flat"; color: "green" | "red" | "yellow" | "blue" }[];
  trends: { title: string; description: string; iconName: string }[];
  anomalies: { description: string; severity: "low" | "medium" | "high" }[];
  forecasts: { prediction: string; timeframe: string }[];
  actionableAdvice: { action: string; reason: string }[];
};

type Props = {
  data: IntelligenceData;
};

const IconMap: Record<string, React.ElementType> = {
  Activity, TrendingUp, TrendingDown, Target, Brain, Sparkles, AlertCircle
};

export function IntelligencePanel({ data }: Props) {
  const container = {
    hidden: { opacity: 0 },
    show: { opacity: 1, transition: { staggerChildren: 0.1 } }
  };

  const item = {
    hidden: { opacity: 0, y: 16 },
    show: { opacity: 1, y: 0, transition: { type: "spring" as const, stiffness: 300, damping: 24 } }
  };

  const getColor = (color: string) => {
    switch (color) {
      case "green": return "var(--success)";
      case "red": return "var(--danger)";
      case "yellow": return "var(--accent)";
      case "blue": return "var(--accent)";
      default: return "var(--text)";
    }
  };

  return (
    <motion.div variants={container} initial="hidden" animate="show" style={{ display: "flex", flexDirection: "column", gap: "24px", marginBottom: "24px" }}>
      
      {/* AI Summary Header */}
      <motion.div variants={item} className="intelligence-summary-card">
        <div style={{ padding: "10px", background: "color-mix(in srgb, var(--accent) 14%, transparent)", border: "1px solid color-mix(in srgb, var(--accent) 28%, transparent)", borderRadius: "var(--radius-md)", color: "var(--accent)", flexShrink: 0 }}>
          <Brain size={22} />
        </div>
        <div>
          <h2 style={{ fontFamily: "var(--font-editorial)", fontSize: "24px", fontWeight: 400, margin: "0 0 6px 0", color: "var(--text)", letterSpacing: "-0.01em" }}>System Intelligence</h2>
          <p style={{ margin: 0, color: "var(--muted)", fontSize: "14.5px", lineHeight: 1.55 }}>{data.summary}</p>
        </div>
      </motion.div>

      {/* Key Metrics Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "16px" }}>
        {data.keyMetrics.map((metric, i) => (
          <motion.div key={i} variants={item} style={{
            background: "var(--panel-bg)",
            backdropFilter: "var(--panel-blur)",
            border: "1px solid var(--line)",
            borderRadius: "var(--radius-lg)",
            padding: "20px",
            display: "flex",
            flexDirection: "column",
            gap: "8px"
          }}>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: "11px", fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--muted)" }}>{metric.label}</span>
            <div style={{ display: "flex", alignItems: "baseline", gap: "12px" }}>
              <span style={{ fontFamily: "var(--font-editorial)", fontSize: "34px", fontWeight: 400, color: "var(--text)", lineHeight: 1 }}>{metric.value}</span>
              <span style={{ 
                fontFamily: "var(--font-mono)",
                fontSize: "11px", 
                fontWeight: 600, 
                color: getColor(metric.color),
                display: "inline-flex",
                alignItems: "center",
                gap: "3px",
                background: `color-mix(in srgb, ${getColor(metric.color)} 14%, transparent)`,
                border: `1px solid color-mix(in srgb, ${getColor(metric.color)} 26%, transparent)`,
                padding: "2px 7px",
                borderRadius: "var(--radius-sm)"
              }}>
                {metric.trendDirection === "up" && <ArrowUp size={14} />}
                {metric.trendDirection === "down" && <ArrowDown size={14} />}
                {metric.trendDirection === "flat" && <Minus size={14} />}
                {metric.trend}
              </span>
            </div>
          </motion.div>
        ))}
      </div>

      <div className="intelligence-grid">
        
        {/* Left Column: Trends & Actionable Advice */}
        <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
          
          {/* Actionable Advice */}
          {data.actionableAdvice && data.actionableAdvice.length > 0 && (
            <motion.div variants={item} style={{
              background: "var(--panel-bg)",
              backdropFilter: "var(--panel-blur)",
              border: "1px solid var(--line)",
              borderRadius: "var(--radius-lg)",
              padding: "24px"
            }}>
              <h3 style={{ fontSize: "15px", fontWeight: 600, margin: "0 0 16px 0", display: "flex", alignItems: "center", gap: "8px" }}>
                <Target size={18} color="var(--accent)" /> Recommended Actions
              </h3>
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                {data.actionableAdvice.map((advice, i) => (
                  <div key={i} style={{ 
                    background: "var(--panel-inner)", 
                    padding: "14px 16px", 
                    borderRadius: "var(--radius-md)",
                    border: "1px solid var(--line)",
                    borderLeft: "3px solid var(--accent)"
                  }}>
                    <div style={{ fontSize: "14.5px", fontWeight: 500, color: "var(--text)", marginBottom: "4px" }}>{advice.action}</div>
                    <div style={{ fontSize: "13px", color: "var(--muted)" }}>{advice.reason}</div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {/* Trends */}
          {data.trends && data.trends.length > 0 && (
            <motion.div variants={item}>
              <h3 style={{ fontSize: "15px", fontWeight: 600, margin: "0 0 16px 0", display: "flex", alignItems: "center", gap: "8px" }}>
                <TrendingUp size={18} color="var(--success)" /> Emerging Trends
              </h3>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))", gap: "16px" }}>
                {data.trends.map((trend, i) => {
                  const Icon = IconMap[trend.iconName] || Sparkles;
                  return (
                    <div key={i} style={{
                      background: "var(--panel-bg)",
                      backdropFilter: "var(--panel-blur)",
                      border: "1px solid var(--line)",
                      borderRadius: "var(--radius-lg)",
                      padding: "20px",
                    }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "8px" }}>
                        <div style={{ padding: "8px", background: "var(--panel-inner)", border: "1px solid var(--line)", borderRadius: "var(--radius-md)", color: "var(--text)" }}>
                          <Icon size={18} />
                        </div>
                        <span style={{ fontSize: "15px", fontWeight: 600, color: "var(--text)" }}>{trend.title}</span>
                      </div>
                      <p style={{ margin: 0, fontSize: "13.5px", color: "var(--muted)", lineHeight: 1.5 }}>{trend.description}</p>
                    </div>
                  )
                })}
              </div>
            </motion.div>
          )}
        </div>

        {/* Right Column: Anomalies & Forecasts */}
        <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
          
          {/* Anomalies */}
          {data.anomalies && data.anomalies.length > 0 && (
            <motion.div variants={item} style={{
              background: "color-mix(in srgb, var(--danger) 6%, var(--panel-bg))",
              backdropFilter: "var(--panel-blur)",
              border: "1px solid color-mix(in srgb, var(--danger) 28%, var(--line))",
              borderRadius: "var(--radius-lg)",
              padding: "24px"
            }}>
              <h3 style={{ fontSize: "15px", fontWeight: 600, margin: "0 0 16px 0", display: "flex", alignItems: "center", gap: "8px", color: "var(--danger)" }}>
                <AlertCircle size={18} /> Anomalies
              </h3>
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                {data.anomalies.map((anomaly, i) => (
                  <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: "12px" }}>
                    <div style={{ 
                      width: "8px", height: "8px", borderRadius: "50%", marginTop: "6px", flexShrink: 0,
                      background: anomaly.severity === "high" ? "var(--danger)" : anomaly.severity === "medium" ? "var(--accent)" : "var(--muted)"
                    }} />
                    <p style={{ margin: 0, fontSize: "13.5px", color: "var(--text)", lineHeight: 1.5 }}>
                      {anomaly.description}
                    </p>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {/* Forecasts */}
          {data.forecasts && data.forecasts.length > 0 && (
            <motion.div variants={item} style={{
              background: "var(--panel-bg)",
              backdropFilter: "var(--panel-blur)",
              border: "1px solid var(--line)",
              borderRadius: "var(--radius-lg)",
              padding: "24px"
            }}>
              <h3 style={{ fontSize: "15px", fontWeight: 600, margin: "0 0 16px 0", display: "flex", alignItems: "center", gap: "8px", color: "var(--accent)" }}>
                <Activity size={18} /> Forecasts
              </h3>
              <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                {data.forecasts.map((forecast, i) => (
                  <div key={i}>
                    <div style={{ fontFamily: "var(--font-mono)", fontSize: "11px", fontWeight: 600, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "4px" }}>
                      {forecast.timeframe}
                    </div>
                    <p style={{ margin: 0, fontSize: "13.5px", color: "var(--text)", lineHeight: 1.5 }}>
                      {forecast.prediction}
                    </p>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

        </div>
      </div>
    </motion.div>
  );
}
