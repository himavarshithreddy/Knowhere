import { useState } from "react";
import { Eye, EyeOff, Lock } from "lucide-react";

const SANCTUARY_PILLARS = [
  {
    title: "Passwordless Coords (AB-1234)",
    body: "Enter with a 6-character code protected by your device passkey, with optional email recovery or Google linking.",
  },
  {
    title: "Android Share & Home Widget",
    body: "Save right over any app, work offline, and see one meaningful save on your Home Screen each day.",
  },
  {
    title: "Full Ownership",
    body: "Export your entire library—notes, links, and summaries—anytime you want.",
  },
];

export function SanctuarySection() {
  const [vaultLocked, setVaultLocked] = useState(true);

  return (
    <section className="kw-band" id="sanctuary" aria-labelledby="sanctuary-heading">
      <div className="kw-band-head">
        <span className="kw-index">04 / PRIVACY</span>
        <h2 id="sanctuary-heading" className="kw-display-h2">
          Private by design. <em>Yours alone.</em>
        </h2>
      </div>

      <div className="sanctuary-grid">
        <div className="vault-preview">
          <div className="vault-preview-head">
            <div className="vault-preview-status">
              <Lock size={15} aria-hidden="true" />
              <span>Private Vault · 4-Digit PIN &amp; Biometrics</span>
            </div>
            <button
              type="button"
              className="vault-toggle-btn"
              onClick={() => setVaultLocked((v) => !v)}
              aria-pressed={!vaultLocked}
            >
              {vaultLocked ? (
                <>
                  <Eye size={14} aria-hidden="true" /> Preview Unlocked
                </>
              ) : (
                <>
                  <EyeOff size={14} aria-hidden="true" /> Lock Vault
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
                : "2027 Private Reflections — visible only after your PIN or fingerprint."}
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
