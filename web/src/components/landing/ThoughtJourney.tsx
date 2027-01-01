const STEPS = [
  {
    num: "01",
    title: "Save in one tap",
    summary:
      "Capture links, Instagram Reels, YouTube videos, notes, images, and PDFs straight from the Android Share overlay or your browser.",
    highlights: ["Reels & YouTube", "Android Share Sheet", "Notes & PDFs"],
  },
  {
    num: "02",
    title: "Understands every video",
    summary:
      "Automatically transcribes spoken words in Reels and videos, writes a crisp AI summary, and applies smart topic tagging and clusters.",
    highlights: ["Transcription", "AI Summary", "Auto-Tagging"],
  },
  {
    num: "03",
    title: "Connects across time",
    summary:
      "Links related saves, recalls them inside ChatGPT & Claude via MCP, tracks Missions & reminders, and protects secrets in a 4-digit Vault.",
    highlights: ["MCP Recall", "Missions & Widget", "Vault & Passkeys"],
  },
];

export function ThoughtJourney() {
  return (
    <section className="kw-band" id="journey" aria-labelledby="journey-heading">
      <div className="kw-band-head">
        <span className="kw-index">Understanding &amp; Flow</span>
        <h2 id="journey-heading" className="kw-display-h2">
          From a quick save to <em>lasting recall.</em>
        </h2>
      </div>

      <div className="journey-steps-grid">
        {STEPS.map((step) => (
          <article key={step.num} className="journey-step-card">
            <span className="journey-beat-num">{step.num}</span>
            <h3>{step.title}</h3>
            <p>{step.summary}</p>
            <div className="journey-chip-row" aria-label={`${step.title} capabilities`}>
              {step.highlights.map((item) => (
                <span key={item} className="journey-chip">
                  {item}
                </span>
              ))}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
