import { Bell, CheckCircle2, Circle, Clock } from "lucide-react";

const MISSION_STEPS = [
  { id: "s1", text: "Gather pricing benchmarks from saved talks", done: true },
  { id: "s2", text: "Outline launch checklist from design notes", done: true },
  { id: "s3", text: "Publish updated release page", done: false },
];

export function MomentumStream() {
  return (
    <section className="kw-band" id="momentum" aria-labelledby="momentum-heading">
      <div className="kw-band-head">
        <span className="kw-index">Rediscovery &amp; Missions</span>
        <h2 id="momentum-heading" className="kw-display-h2">
          Save without forgetting. <em>Act when it counts.</em>
        </h2>
        <p className="kw-band-lead">
          Turn important saves into Missions with clear steps, or let Knowhere
          resurface older discoveries when your recent searches point back to them.
        </p>
      </div>

      <div className="momentum-grid">
        <article className="momentum-panel">
          <div className="momentum-panel-head">
            <span>Resurfaced Today</span>
            <Clock size={15} aria-hidden="true" />
          </div>

          <p className="resurface-reason">
            Saved 4 months ago · Matches your recent searches.
          </p>

          <div className="resurface-card">
            <span className="resurface-meta">YouTube · 06:15 highlight</span>
            <h3>How Recall Works</h3>
            <p>&ldquo;Old ideas stick when they return right as you need them.&rdquo;</p>
          </div>

          <p className="momentum-quiet-note">
            Timezone-aware nudges via Android Home Widget &amp; Web Push.
          </p>
        </article>

        <article className="momentum-panel">
          <div className="momentum-panel-head">
            <span>Active Mission · 2/3 steps</span>
            <span>Due Friday</span>
          </div>

          <h3 className="mission-title">Prepare Product Launch</h3>

          <div className="mission-bar" aria-hidden="true">
            <div className="mission-bar-fill" style={{ width: "67%" }} />
          </div>

          <ul className="momentum-checklist" aria-label="Mission milestones">
            {MISSION_STEPS.map((step) => (
              <li
                key={step.id}
                className={`momentum-check-row${step.done ? " is-done" : ""}`}
              >
                {step.done ? (
                  <CheckCircle2 size={16} aria-hidden="true" />
                ) : (
                  <Circle size={16} aria-hidden="true" />
                )}
                <span>{step.text}</span>
              </li>
            ))}
          </ul>

          <div className="reminder-picker">
            <span className="reminder-picker-label">
              <Bell size={14} aria-hidden="true" /> Scheduled reminder: Tonight · 10 PM
            </span>
          </div>
        </article>
      </div>
    </section>
  );
}
