import { useState } from "react";

const BEATS = [
  {
    num: "01",
    title: "Save in one tap",
    summary: "Drop any link, Reel, video, or note straight from Android or your browser.",
  },
  {
    num: "02",
    title: "Understands every video",
    summary: "Transcribes what's actually spoken in YouTube videos and Reels.",
  },
  {
    num: "03",
    title: "Connects across time",
    summary: "Links each new save to older notes and projects automatically.",
  },
];

const TRANSCRIPT_MOMENTS = [
  { time: "00:14", quote: "Bookmarks fail because links have no memory." },
  { time: "00:34", quote: "Pair one expressive serif headline with generous spacing." },
  { time: "00:58", quote: "Keep private notes locked; let everything else connect." },
];

export function ThoughtJourney() {
  const [beat, setBeat] = useState(0);
  const [activeMoment, setActiveMoment] = useState(1);

  return (
    <section className="kw-band" id="journey" aria-labelledby="journey-heading">
      <div className="kw-band-head">
        <span className="kw-index">01 / HOW IT WORKS</span>
        <h2 id="journey-heading" className="kw-display-h2">
          From a quick save to <em>lasting recall.</em>
        </h2>
      </div>

      <div className="journey-grid">
        <div className="journey-beats" role="tablist" aria-label="How Knowhere processes a save">
          {BEATS.map((item, idx) => {
            const active = beat === idx;
            return (
              <button
                key={item.num}
                type="button"
                role="tab"
                aria-selected={active}
                className={`journey-beat${active ? " is-active" : ""}`}
                onClick={() => setBeat(idx)}
              >
                <span className="journey-beat-num">{item.num}</span>
                <div className="journey-beat-copy">
                  <h3>{item.title}</h3>
                  <p>{item.summary}</p>
                </div>
              </button>
            );
          })}
        </div>

        <div className="journey-artifact" role="tabpanel" aria-live="polite">
          <div className="artifact-header">
            <span className="artifact-kind">
              {beat === 0
                ? "Step 01 · 1-Tap Save"
                : beat === 1
                ? "Step 02 · Spoken Transcript"
                : "Step 03 · Auto-Linked"}
            </span>
            <span className="artifact-origin">Instagram Reel · 0:48</span>
          </div>

          <h3 className="artifact-title">Quiet Typography Tips</h3>

          {beat === 0 && (
            <div className="artifact-phone-sheet">
              <div className="artifact-sheet-bar" aria-hidden="true" />
              <p className="artifact-sheet-label">Share to Knowhere</p>
              <div className="artifact-sheet-fields">
                <div>
                  <span>Cluster</span>
                  <strong>Design</strong>
                </div>
                <div>
                  <span>Remind</span>
                  <strong>Tonight · 10 PM</strong>
                </div>
              </div>
              <p className="artifact-sheet-done">Saved immediately—back to your feed.</p>
            </div>
          )}

          {beat === 1 && (
            <div className="artifact-stage-transcript">
              <div className="transcript-moments">
                {TRANSCRIPT_MOMENTS.map((m, idx) => (
                  <button
                    key={m.time}
                    type="button"
                    className={`transcript-moment${activeMoment === idx ? " is-active" : ""}`}
                    onClick={() => setActiveMoment(idx)}
                  >
                    <span className="moment-time">{m.time}</span>
                    <span className="moment-quote">&ldquo;{m.quote}&rdquo;</span>
                  </button>
                ))}
              </div>
              <div className="transcript-tags">
                Themes: <strong>Typography</strong> · <strong>Editorial</strong>
              </div>
            </div>
          )}

          {beat === 2 && (
            <div className="connection-thread-list">
              <div className="connection-thread-item">
                <span>Saved 3 weeks ago · PDF</span>
                <strong>Spatial Memory Notes</strong>
              </div>
              <div className="connection-thread-item">
                <span>Saved last week · Note</span>
                <strong>Editorial Grid Study</strong>
              </div>
              <div className="connection-thread-item">
                <span>Active Mission · 2/3</span>
                <strong>Ship Studio Site</strong>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
