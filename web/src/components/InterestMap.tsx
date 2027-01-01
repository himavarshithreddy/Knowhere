import { useEffect, useState } from "react";
import { Activity, Map } from "lucide-react";
import { api } from "../lib/api";

type InterestCluster = {
  topic: string;
  tags: string[];
  resourceCount: number;
  recentActivity: boolean;
};

export function InterestMap() {
  const [clusters, setClusters] = useState<InterestCluster[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    api.getInterests().then(res => {
      if (mounted) {
        setClusters(Array.isArray(res?.interests) ? res.interests : []);
        setLoading(false);
      }
    }).catch(err => {
      console.error(err);
      if (mounted) setLoading(false);
    });
    return () => { mounted = false; };
  }, []);

  if (loading) return null;
  if (clusters.length === 0) return null;

  return (
    <section>
      <h2 style={{ fontSize: "22px", display: "flex", alignItems: "center", gap: "10px", marginBottom: "16px" }}>
        <Map size={22} color="var(--accent)" /> Interest Map
      </h2>
      <div className="interest-map">
        <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
          {clusters.map((cluster) => (
            <div key={cluster.topic} style={{
              background: "var(--panel-bg)",
              border: "1px solid var(--line)",
              borderRadius: "var(--radius-sm)",
              padding: "8px 14px",
              display: "flex",
              alignItems: "center",
              gap: "8px",
              fontSize: "13px"
            }}>
              <span style={{ textTransform: "capitalize", fontWeight: 500 }}>{cluster.topic}</span>
              <span style={{ color: "var(--muted)", fontSize: "12px" }}>{cluster.resourceCount}</span>
              {cluster.recentActivity && (
                <span title="Recent activity">
                  <Activity size={14} color="var(--success)" />
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
