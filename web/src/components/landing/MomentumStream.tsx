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
        <h2 id="momentum-heading" className="kw-display-h2">
          Don&apos;t just save it. <em>Follow through.</em>
        </h2>
        <p className="kw-band-lead">
          Turn any save into a Mission with checklist steps and a target date,
          or let Knowhere resurface older discoveries when your recent searches
          lead back to them.
        </p>
      </div>

      <div className="momentum-grid">
        <article className="momentum-panel">
          <div className="momentum-panel-head">
            <span>Sample rediscovery</span>
            <Clock size={15} aria-hidden="true" />
          </div>

          <p className="resurface-reason">
            Saved 4 months ago · Matches recent searches.
          </p>

          <div className="resurface-card">
            <span className="resurface-meta">YouTube · 06:15 highlight</span>
            <h3>How Recall Works</h3>
            <p>&ldquo;Old ideas stick when they return right as you need them.&rdquo;</p>
          </div>

          <p className="momentum-quiet-note">
            Reminders follow your time zone on the Android Home Widget and web
            notifications.
          </p>
        </article>

        <article className="momentum-panel">
          <div className="momentum-panel-head">
            <span>Sample Mission · 2/3 done</span>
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
              <Bell size={14} aria-hidden="true" /> Example reminder: Tonight · 10 PM
            </span>
          </div>
        </article>
      </div>
    </section>
  );
}
