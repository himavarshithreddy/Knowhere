import { useState } from "react";
import { Bell, CheckSquare, Clock, Square } from "lucide-react";

const REMINDER_OPTIONS = ["Tonight · 10 PM", "Tomorrow · 11 AM", "In 2 Days"] as const;

const INITIAL_STEPS = [
  { id: "s1", text: "Collect 3 layout studies from Reels", done: true },
  { id: "s2", text: "Draft project stories from notes", done: true },
  { id: "s3", text: "Publish updated studio site", done: false },
];

export function MomentumStream() {
  const [steps, setSteps] = useState(INITIAL_STEPS);
  const [reminder, setReminder] = useState<(typeof REMINDER_OPTIONS)[number]>(REMINDER_OPTIONS[0]);
  const [pulseState, setPulseState] = useState<"active" | "opened" | "snoozed">("active");

  const toggleStep = (id: string) => {
    setSteps((prev) => prev.map((s) => (s.id === id ? { ...s, done: !s.done } : s)));
  };

  const completed = steps.filter((s) => s.done).length;

  return (
    <section className="kw-band" id="momentum" aria-labelledby="momentum-heading">
      <div className="kw-band-head">
        <span className="kw-index">03 / REDISCOVERY &amp; MISSIONS</span>
        <h2 id="momentum-heading" className="kw-display-h2">
          Save without forgetting. <em>Act when it counts.</em>
        </h2>
        <p className="kw-band-lead">
          Turn important saves into Missions with steps, or let Knowhere
          resurface older ideas right when your searches point back to them.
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

          <div className="resurface-actions">
            {pulseState === "active" ? (
              <>
                <button
                  type="button"
                  className="kw-btn kw-btn--small-primary"
                  onClick={() => setPulseState("opened")}
                >
                  Open Memory
                </button>
                <button
                  type="button"
                  className="kw-btn kw-btn--small-ghost"
                  onClick={() => setPulseState("snoozed")}
                >
                  Later
                </button>
              </>
            ) : (
              <p className="resurface-feedback" role="status">
                {pulseState === "opened"
                  ? "Marked helpful for future recall."
                  : "Snoozed—won't nag you."}{" "}
                <button
                  type="button"
                  className="resurface-reset"
                  onClick={() => setPulseState("active")}
                >
                  Reset
                </button>
              </p>
            )}
          </div>
        </article>

        <article className="momentum-panel">
          <div className="momentum-panel-head">
            <span>Active Mission · {completed}/{steps.length} steps</span>
            <span>Jan 15</span>
          </div>

          <h3 className="mission-title">Ship Studio Site</h3>

          <div className="mission-bar" aria-hidden="true">
            <div
              className="mission-bar-fill"
              style={{ width: `${Math.round((completed / steps.length) * 100)}%` }}
            />
          </div>

          <ul className="momentum-checklist" aria-label="Mission milestones">
            {steps.map((step) => (
              <li key={step.id}>
                <button
                  type="button"
                  className={`momentum-check-btn${step.done ? " is-done" : ""}`}
                  onClick={() => toggleStep(step.id)}
                  aria-pressed={step.done}
                >
                  {step.done ? (
                    <CheckSquare size={16} aria-hidden="true" />
                  ) : (
                    <Square size={16} aria-hidden="true" />
                  )}
                  <span>{step.text}</span>
                </button>
              </li>
            ))}
          </ul>

          <div className="reminder-picker">
            <span className="reminder-picker-label">
              <Bell size={14} aria-hidden="true" /> Remind me:
            </span>
            <div className="reminder-options" role="group" aria-label="Quick reminder times">
              {REMINDER_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  className={`reminder-opt-btn${reminder === opt ? " is-active" : ""}`}
                  onClick={() => setReminder(opt)}
                  aria-pressed={reminder === opt}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>
        </article>
      </div>
    </section>
  );
}
