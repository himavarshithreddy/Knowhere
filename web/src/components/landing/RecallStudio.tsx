import { useMemo, useState } from "react";
import { Search, Sparkles } from "lucide-react";

const MEMORY_BANK = [
  {
    id: "m1",
    title: "Quiet Typography Tips",
    type: "Reel · 00:34",
    snippet: "\"Pair one expressive serif headline with generous spacing.\"",
    keywords: ["typography", "serif", "design", "portfolio", "reel"],
  },
  {
    id: "m2",
    title: "Kyoto Morning Coffee",
    type: "Reel · 3 weeks ago",
    snippet: "Higashiyama before 8 AM for quiet pour-overs and ceramics.",
    keywords: ["kyoto", "japan", "coffee", "trip"],
  },
  {
    id: "m3",
    title: "How Recall Works",
    type: "YouTube · 06:15",
    snippet: "Old ideas stick best when they return right as you need them.",
    keywords: ["memory", "learning", "recall", "youtube"],
  },
  {
    id: "m4",
    title: "Editorial Grid Study",
    type: "Note · Last week",
    snippet: "Clean hairline borders and whitespace beat repetitive cards.",
    keywords: ["grid", "editorial", "portfolio", "layout", "note"],
  },
];

const QUICK_PROMPTS = ["typography", "kyoto", "memory", "portfolio"];

const AI_DIALOGUES = [
  {
    id: "claude",
    assistant: "Claude",
    question: "What typography tips did I save for my portfolio?",
    answer:
      "You saved a Reel recommending one expressive serif headline with generous spacing, plus your Editorial Grid Study note.",
    sources: ["Quiet Typography Tips (00:34)", "Editorial Grid Study"],
  },
  {
    id: "chatgpt",
    assistant: "ChatGPT",
    question: "What was that Kyoto coffee spot I saved?",
    answer:
      "From your Reel 3 weeks ago: start in Higashiyama before 8 AM for quiet pour-over coffee.",
    sources: ["Kyoto Morning Coffee (Reel)"],
  },
];

export function RecallStudio() {
  const [query, setQuery] = useState("typography");
  const [aiIndex, setAiIndex] = useState(0);

  const { matches, noExactMatch } = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return { matches: MEMORY_BANK.slice(0, 2), noExactMatch: false };
    const filtered = MEMORY_BANK.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.snippet.toLowerCase().includes(q) ||
        item.keywords.some((k) => k.includes(q) || q.includes(k))
    );
    return {
      matches: filtered.slice(0, 2),
      noExactMatch: filtered.length === 0,
    };
  }, [query]);

  const activeDialogue = AI_DIALOGUES[aiIndex];

  return (
    <section className="kw-band" id="recall" aria-labelledby="recall-heading">
      <div className="kw-band-head">
        <h2 id="recall-heading" className="kw-display-h2">
          Search what you saved. <em>Or ask your AI.</em>
        </h2>
        <p className="kw-band-lead">
          Find a half-remembered quote from a video or note, or connect Knowhere
          to ChatGPT and Claude so they answer using your own library.
        </p>
      </div>

      <div className="recall-studio-grid">
        <div className="recall-pane">
          <div className="recall-pane-head">
            <h3>Search your Library</h3>
            <span>Sample data · notes &amp; transcripts</span>
          </div>

          <div className="recall-search-box">
            <Search size={16} aria-hidden="true" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Try: typography, kyoto, memory…"
              aria-label="Search sample memories"
            />
          </div>

          <div className="recall-prompts" aria-label="Example search topics">
            {QUICK_PROMPTS.map((p) => (
              <button
                key={p}
                type="button"
                className={`recall-prompt-btn${
                  query.toLowerCase() === p ? " is-active" : ""
                }`}
                onClick={() => setQuery(p)}
              >
                {p}
              </button>
            ))}
          </div>

          <div className="recall-results" aria-live="polite">
            {noExactMatch ? (
              <p className="recall-no-match">
                No match in this sample. Try <strong>typography</strong>,{" "}
                <strong>kyoto</strong>, <strong>memory</strong>, or{" "}
                <strong>portfolio</strong>.
              </p>
            ) : (
              matches.map((item) => (
                <article key={item.id} className="recall-result-row">
                  <div className="recall-result-meta">
                    <span>{item.type}</span>
                  </div>
                  <h4>{item.title}</h4>
                  <p>{item.snippet}</p>
                </article>
              ))
            )}
          </div>
        </div>

        <div className="recall-pane">
          <div className="recall-pane-head">
            <h3>ChatGPT &amp; Claude (MCP)</h3>
            <div className="recall-ai-switch" role="tablist" aria-label="AI assistant examples">
              {AI_DIALOGUES.map((d, idx) => (
                <button
                  key={d.id}
                  type="button"
                  role="tab"
                  aria-selected={aiIndex === idx}
                  className={`recall-ai-btn${aiIndex === idx ? " is-active" : ""}`}
                  onClick={() => setAiIndex(idx)}
                >
                  {d.assistant}
                </button>
              ))}
            </div>
          </div>

          <div className="recall-dialogue" role="tabpanel">
            <div className="dialogue-turn dialogue-turn--user">
              <span className="dialogue-role">You</span>
              <p>{activeDialogue.question}</p>
            </div>

            <div className="dialogue-bridge">
              <Sparkles size={14} aria-hidden="true" />
              <span>Example match from your saves</span>
            </div>

            <div className="dialogue-turn dialogue-turn--assistant">
              <span className="dialogue-role">{activeDialogue.assistant}</span>
              <p>{activeDialogue.answer}</p>
              <div className="dialogue-sources">
                {activeDialogue.sources.map((src) => (
                  <span key={src} className="dialogue-source-ref">
                    {src}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
