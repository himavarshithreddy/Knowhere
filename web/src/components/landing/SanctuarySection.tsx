import { useState } from "react";
import { Eye, EyeOff, Lock } from "lucide-react";

const SANCTUARY_PILLARS = [
  {
    title: "Passkey Coords (AB-1234)",
    body: "Sign in with a 6-character code and your device passkey—no passwords required. Add email recovery or Google anytime.",
  },
  {
    title: "Android Share & Widget",
    body: "Share straight from Instagram, YouTube, or any app, even offline. Wake up to one meaningful save on your Home Screen each day.",
  },
  {
    title: "Full Data Ownership",
    body: "Export your notes, links, and summaries as JSON or CSV whenever you want.",
  },
];

export function SanctuarySection() {
  const [vaultLocked, setVaultLocked] = useState(true);

  return (
    <section className="kw-band" id="sanctuary" aria-labelledby="sanctuary-heading">
      <div className="kw-band-head">
        <h2 id="sanctuary-heading" className="kw-display-h2">
          Private when it needs to be. <em>Yours always.</em>
        </h2>
      </div>

      <div className="sanctuary-grid">
        <div className="vault-preview">
          <div className="vault-preview-head">
            <div className="vault-preview-status">
              <Lock size={15} aria-hidden="true" />
              <span>Private Vault · 4-Digit PIN</span>
            </div>
            <button
              type="button"
              className="vault-toggle-btn"
              onClick={() => setVaultLocked((v) => !v)}
              aria-pressed={!vaultLocked}
            >
              {vaultLocked ? (
                <>
                  <Eye size={14} aria-hidden="true" /> Preview unlocked
                </>
              ) : (
                <>
                  <EyeOff size={14} aria-hidden="true" /> Lock vault
                </>
              )}
            </button>
          </div>

          <div className={`vault-item${vaultLocked ? " is-locked" : ""}`}>
            <div className="vault-item-meta">
              <span>Personal Journal &amp; Docs</span>
              <span>{vaultLocked ? "PIN • • • •" : "Unlocked"}</span>
            </div>
            <p className="vault-item-body">
              {vaultLocked
                ? "Hidden from home widgets, reminders, and AI assistants."
                : "2027 Private Reflections. Visible only after entering your 4-digit PIN."}
            </p>
          </div>
        </div>

        <div className="sanctuary-ledger">
          {SANCTUARY_PILLARS.map((item) => (
            <article key={item.title} className="sanctuary-row">
              <h3>{item.title}</h3>
              <p>{item.body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
