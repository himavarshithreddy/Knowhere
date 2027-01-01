import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowDownRight, ArrowRight, Plus } from "lucide-react";

type SpatialAtlasHeroProps = {
  isAuthenticated: boolean;
  onOpenAuth: () => void;
};

type MemoryKind = "all" | "video" | "thought" | "mission";

export type AtlasNode = {
  id: string;
  kind: Exclude<MemoryKind, "all">;
  tag: string;
  title: string;
  source: string;
  excerpt: string;
  x: number;
  y: number;
  links: string[];
};

const INITIAL_NODES: AtlasNode[] = [
  {
    id: "n-typo",
    kind: "video",
    tag: "Reel · 0:48",
    title: "Quiet Typography Tips",
    source: "Instagram Reel · 00:34",
    excerpt: "\"Pair one expressive serif headline with generous spacing.\"",
    x: 20,
    y: 28,
    links: ["n-portfolio", "n-spatial", "n-mission"],
  },
  {
    id: "n-spatial",
    kind: "thought",
    tag: "PDF · 14p",
    title: "Spatial Memory Notes",
    source: "Saved PDF · 3 weeks ago",
    excerpt: "Visual placement sticks far better than nested folders.",
    x: 52,
    y: 22,
    links: ["n-typo", "n-lecture"],
  },
  {
    id: "n-lecture",
    kind: "video",
    tag: "YouTube · 18m",
    title: "How Recall Works",
    source: "YouTube Transcript · 06:15",
    excerpt: "\"Old ideas stick when they return right as you need them.\"",
    x: 80,
    y: 30,
    links: ["n-spatial", "n-kyoto"],
  },
  {
    id: "n-portfolio",
    kind: "thought",
    tag: "Note",
    title: "Editorial Grid Study",
    source: "Personal Note · Last week",
    excerpt: "Clean hairline borders and whitespace beat repetitive cards.",
    x: 26,
    y: 70,
    links: ["n-typo", "n-mission"],
  },
  {
    id: "n-mission",
    kind: "mission",
    tag: "Mission · 2/3",
    title: "Ship Studio Site",
    source: "Active Mission · Reminder Tonight",
    excerpt: "2 of 3 steps done — linked to your typography & grid saves.",
    x: 56,
    y: 72,
    links: ["n-typo", "n-portfolio"],
  },
  {
    id: "n-kyoto",
    kind: "video",
    tag: "Reel · 0:54",
    title: "Kyoto Morning Coffee",
    source: "Instagram Reel · 00:22",
    excerpt: "\"Start in Higashiyama before 8 AM for quiet pour-overs.\"",
    x: 82,
    y: 68,
    links: ["n-lecture"],
  },
];

const FILTERS: { id: MemoryKind; label: string }[] = [
  { id: "all", label: "All" },
  { id: "video", label: "Videos" },
  { id: "thought", label: "Notes" },
  { id: "mission", label: "Missions" },
];

export function SpatialAtlasHero({
  isAuthenticated,
  onOpenAuth,
}: SpatialAtlasHeroProps) {
  const [nodes, setNodes] = useState<AtlasNode[]>(INITIAL_NODES);
  const [selectedId, setSelectedId] = useState<string>("n-typo");
  const [filter, setFilter] = useState<MemoryKind>("all");
  const [draftThought, setDraftThought] = useState("");

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedId) ?? nodes[0],
    [nodes, selectedId]
  );

  const connectedSet = useMemo(() => {
    const set = new Set<string>([selectedNode.id]);
    for (const id of selectedNode.links) set.add(id);
    return set;
  }, [selectedNode]);

  const edges = useMemo(() => {
    const list: {
      from: AtlasNode;
      to: AtlasNode;
      key: string;
      active: boolean;
      dimmed: boolean;
    }[] = [];
    const seen = new Set<string>();
    for (const node of nodes) {
      for (const targetId of node.links) {
        const pairKey = [node.id, targetId].sort().join("--");
        if (seen.has(pairKey)) continue;
        const target = nodes.find((n) => n.id === targetId);
        if (!target) continue;
        seen.add(pairKey);
        const fromMatches = filter === "all" || node.kind === filter;
        const toMatches = filter === "all" || target.kind === filter;
        const dimmed = !(fromMatches && toMatches);
        const active =
          !dimmed &&
          (node.id === selectedNode.id || target.id === selectedNode.id);
        list.push({ from: node, to: target, key: pairKey, active, dimmed });
      }
    }
    return list;
  }, [nodes, selectedNode, filter]);

  const handleFilterChange = (nextFilter: MemoryKind) => {
    setFilter(nextFilter);
    if (nextFilter !== "all" && selectedNode.kind !== nextFilter) {
      const firstMatch = nodes.find((n) => n.kind === nextFilter);
      if (firstMatch) setSelectedId(firstMatch.id);
    }
  };

  const handleDropThought = (event: FormEvent) => {
    event.preventDefault();
    const text = draftThought.trim();
    if (!text) return;
    const newId = `n-custom-${nodes.length}`;
    const anchor = selectedNode;
    const candidates = [
      { x: 40, y: 48 },
      { x: 66, y: 48 },
      { x: 36, y: 20 },
      { x: 66, y: 20 },
      { x: 40, y: 80 },
      { x: 70, y: 80 },
    ];
    let bestPos = candidates[0];
    let bestMinDist = -1;
    for (const c of candidates) {
      const minDist = nodes.reduce((acc, n) => {
        const d = Math.hypot(n.x - c.x, n.y - c.y);
        return Math.min(acc, d);
      }, Infinity);
      if (minDist > bestMinDist) {
        bestMinDist = minDist;
        bestPos = c;
      }
    }
    const newNode: AtlasNode = {
      id: newId,
      kind: "thought",
      tag: "New Note",
      title: text.length > 32 ? `${text.slice(0, 32)}…` : text,
      source: "Captured live · Connected automatically",
      excerpt: `"${text}"`,
      x: bestPos.x,
      y: bestPos.y,
      links: [anchor.id],
    };
    setNodes((prev) =>
      prev
        .map((n) =>
          n.id === anchor.id ? { ...n, links: [...n.links, newId] } : n
        )
        .concat(newNode)
    );
    setFilter("all");
    setSelectedId(newId);
    setDraftThought("");
  };

  return (
    <section className="atlas-hero" id="atlas" aria-labelledby="atlas-heading">
      <div className="atlas-intro">
        <div className="atlas-title-block">
          <p className="atlas-kicker">Your Second Brain</p>
          <h1 id="atlas-heading" className="atlas-headline">
            Everything you save, <em>connected.</em>
          </h1>
        </div>

        <div className="atlas-lead-block">
          <p className="atlas-lead">
            Save links, videos, and notes in a second. Knowhere connects what
            you find and brings it back when you need it.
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
      </div>

      {/* Interactive Spatial Atlas Canvas */}
      <div className="atlas-stage" aria-label="Interactive knowledge map">
        <div className="atlas-toolbar">
          <div className="atlas-filters" role="group" aria-label="Filter memories on map">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                className={`atlas-filter-btn${filter === f.id ? " is-active" : ""}`}
                onClick={() => handleFilterChange(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>

          <form className="atlas-capture-form" onSubmit={handleDropThought}>
            <input
              type="text"
              value={draftThought}
              onChange={(e) => setDraftThought(e.target.value)}
              placeholder="Pin a quick thought…"
              aria-label="Drop a thought onto the map"
              maxLength={80}
            />
            <button type="submit" aria-label="Pin thought to map">
              <Plus size={15} aria-hidden="true" />
              <span>Pin</span>
            </button>
          </form>
        </div>

        <div className="atlas-field">
          <svg
            className="atlas-edges"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {edges.map(({ from, to, key, active, dimmed }) => {
              const mx = (from.x + to.x) / 2;
              const my = (from.y + to.y) / 2 - 6;
              return (
                <path
                  key={key}
                  d={`M ${from.x} ${from.y} Q ${mx} ${my} ${to.x} ${to.y}`}
                  className={`atlas-edge${active ? " is-active" : ""}${
                    dimmed ? " is-dimmed" : ""
                  }`}
                />
              );
            })}
          </svg>

          {nodes.map((node) => {
            const isSelected = node.id === selectedNode.id;
            const isConnected = connectedSet.has(node.id);
            const matchesFilter = filter === "all" || node.kind === filter;
            return (
              <button
                key={node.id}
                type="button"
                className={`atlas-node atlas-node--${node.kind}${
                  isSelected ? " is-selected" : ""
                }${isConnected ? " is-connected" : ""}${
                  !matchesFilter ? " is-dimmed" : ""
                }`}
                style={{ left: `${node.x}%`, top: `${node.y}%` }}
                onClick={() => setSelectedId(node.id)}
                aria-pressed={isSelected}
              >
                <span className="atlas-node-tag">{node.tag}</span>
                <span className="atlas-node-title">{node.title}</span>
              </button>
            );
          })}
        </div>

        {/* Live Inspector Strip */}
        <div className="atlas-inspector" aria-live="polite">
          <div className="atlas-inspector-main">
            <span className="atlas-inspector-source">{selectedNode.source}</span>
            <h2 className="atlas-inspector-title">{selectedNode.title}</h2>
            <p className="atlas-inspector-excerpt">{selectedNode.excerpt}</p>
          </div>
          <div className="atlas-inspector-links">
            <span className="atlas-inspector-links-label">
              Connected ({selectedNode.links.length})
            </span>
            <div className="atlas-link-list">
              {selectedNode.links.map((linkId) => {
                const target = nodes.find((n) => n.id === linkId);
                if (!target) return null;
                return (
                  <button
                    key={target.id}
                    type="button"
                    className="atlas-link-jump"
                    onClick={() => setSelectedId(target.id)}
                  >
                    <span>→ {target.title}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
