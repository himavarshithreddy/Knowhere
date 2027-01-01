import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, Copy, ExternalLink, Instagram, LoaderCircle, RefreshCw, RotateCcw, Unlink } from "lucide-react";
import type {
  InstagramActivityItem,
  InstagramIntegrationStatus,
  InstagramPairingResponse,
  InstagramPreferences,
} from "@knowhere/shared";
import { api } from "../lib/api";
import { useData } from "../contexts/DataContext";

interface Props {
  onMessage: (message: string) => void;
  onRequestDisconnect: (confirmFn: () => Promise<void>) => void;
}

function formatCountdown(expiresAtIso: string, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((new Date(expiresAtIso).getTime() - nowMs) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function InstagramSettingsSection({ onMessage, onRequestDisconnect }: Props) {
  const navigate = useNavigate();
  const { categories, refresh } = useData();
  const [status, setStatus] = useState<InstagramIntegrationStatus | null>(null);
  const [activity, setActivity] = useState<InstagramActivityItem[]>([]);
  const [activityLoading, setActivityLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [prefBusy, setPrefBusy] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [pairing, setPairing] = useState<InstagramPairingResponse | null>(null);
  const [copied, setCopied] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const loadActivity = useCallback(async () => {
    setActivityLoading(true);
    try {
      const res = await api.getInstagramActivity();
      setActivity(Array.isArray(res?.activity) ? res.activity : []);
    } catch {
      // Non-fatal
    } finally {
      setActivityLoading(false);
    }
  }, []);

  const loadStatus = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const next = await api.getInstagramStatus();
      setStatus(next);
      setError("");
      if (next.connected) {
        setPairing(null);
      } else if (!next.pendingPairing) {
        setPairing(null);
      }
      return next;
    } catch (err) {
      if (!silent) {
        setError(err instanceof Error ? err.message : "Could not load Instagram status.");
      }
      return null;
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus().then((next) => {
      if (next?.connected) {
        void loadActivity();
      }
    });
  }, [loadStatus, loadActivity]);

  const activeExpiresAt = pairing?.expiresAt ?? status?.pendingPairing?.expiresAt ?? null;
  const isPairingActive = Boolean(!status?.connected && activeExpiresAt && new Date(activeExpiresAt).getTime() > nowMs);

  useEffect(() => {
    if (!isPairingActive || !activeExpiresAt) return;
    const tickTimer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    const pollTimer = window.setInterval(() => {
      void loadStatus(true).then((next) => {
        if (next?.connected) {
          onMessage("Instagram account connected to Knowhere!");
          void loadActivity();
        }
      });
    }, 3000);

    return () => {
      window.clearInterval(tickTimer);
      window.clearInterval(pollTimer);
    };
  }, [isPairingActive, activeExpiresAt, loadStatus, loadActivity, onMessage]);

  const startPairing = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await api.createInstagramPairing();
      setPairing(res);
      setNowMs(Date.now());
      await loadStatus(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not start Instagram pairing.";
      setError(msg);
      onMessage(msg);
    } finally {
      setBusy(false);
    }
  };

  const cancelPairing = async () => {
    setBusy(true);
    setError("");
    try {
      await api.cancelInstagramPairing();
      setPairing(null);
      await loadStatus(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not cancel pairing.";
      setError(msg);
    } finally {
      setBusy(false);
    }
  };

  const copyCode = async () => {
    if (!pairing?.code) return;
    try {
      await navigator.clipboard.writeText(pairing.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onMessage(`Copy this code: ${pairing.code}`);
    }
  };

  const handleDisconnect = () => {
    onRequestDisconnect(async () => {
      setBusy(true);
      setError("");
      try {
        await api.disconnectInstagram();
        setPairing(null);
        setActivity([]);
        await loadStatus(true);
        onMessage("Instagram account disconnected.");
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Could not disconnect Instagram.";
        setError(msg);
        onMessage(msg);
      } finally {
        setBusy(false);
      }
    });
  };

  const updatePref = async (patch: Partial<InstagramPreferences>) => {
    if (!status) return;
    setPrefBusy(true);
    setError("");
    try {
      const updated = await api.updateInstagramPreferences(patch);
      setStatus({ ...status, preferences: updated });
      onMessage("Instagram preferences saved.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not update Instagram preferences.";
      setError(msg);
      onMessage(msg);
    } finally {
      setPrefBusy(false);
    }
  };

  const retryActivity = async (itemId: string) => {
    setRetryingId(itemId);
    try {
      await api.retryInstagramActivity(itemId);
      onMessage("Retry queued for Instagram item.");
      await loadActivity();
      await refresh({ background: true });
    } catch (err) {
      onMessage(err instanceof Error ? err.message : "Could not retry item.");
    } finally {
      setRetryingId(null);
    }
  };

  const handleName = status?.instagramHandle || pairing?.instagramHandle || "knowhere.space";

  return (
    <section id="settings-integrations" className="settings-section">
      <div className="settings-heading">
        <span className="settings-heading-icon"><Instagram /></span>
        <div style={{ flex: 1 }}>
          <div className="ig-heading-row">
            <h2>Integrations</h2>
            {status?.connected && <span className="verified">Connected</span>}
            {!status?.connected && isPairingActive && <span className="verified coords">Awaiting DM</span>}
          </div>
          <p>Connect your Instagram account to save Reels and posts directly via DM to @{handleName}.</p>
        </div>
      </div>

      {loading ? (
        <div className="ig-loading-row">
          <LoaderCircle className="spin" size={16} />
          <span>Checking Instagram connection...</span>
        </div>
      ) : (
        <>
          {error && (
            <p className="form-error" role="alert" style={{ marginTop: 0, marginBottom: "12px" }}>
              {error}
            </p>
          )}

          {status && !status.configured && !status.connected && (
            <p className="settings-hint">
              {status.tokenStatus === "expired" || status.tokenStatus === "invalid"
                ? "Instagram platform authorization needs renewal on the server. Existing links remain preserved."
                : "Instagram server credentials are not configured in this environment yet. You can still generate a test pairing code."}
            </p>
          )}

          {status?.connected && status.account ? (
            <div className="ig-connected-box">
              <div className="account-row">
                {status.account.profilePicUrl ? (
                  <img
                    src={status.account.profilePicUrl}
                    alt={status.account.username ? `@${status.account.username}` : "Instagram profile"}
                    width="44"
                    height="44"
                  />
                ) : (
                  <div className="avatar">
                    <Instagram size={18} />
                  </div>
                )}
                <div className="account-meta">
                  <strong>
                    {status.account.username
                      ? `@${status.account.username}`
                      : status.account.displayName || "Instagram Account"}
                  </strong>
                  <span>
                    Linked {new Date(status.account.linkedAt).toLocaleDateString()}
                    {status.account.displayName && status.account.username ? ` · ${status.account.displayName}` : ""}
                  </span>
                </div>
                <button
                  type="button"
                  className="button secondary"
                  disabled={busy}
                  onClick={handleDisconnect}
                >
                  <Unlink size={15} /> Disconnect
                </button>
              </div>

              <div className="settings-list ig-prefs-list">
                <div className="setting-row">
                  <div className="setting-row-text">
                    <strong>Auto-save shared content</strong>
                    <span>Automatically save supported Instagram DMs into your Knowhere library.</span>
                  </div>
                  <input
                    type="checkbox"
                    aria-label="Auto-save shared content"
                    checked={status.preferences.autoSave}
                    disabled={prefBusy}
                    onChange={(e) => void updatePref({ autoSave: e.target.checked })}
                  />
                </div>
                <div className="setting-row">
                  <div className="setting-row-text">
                    <strong>Save Instagram Reels</strong>
                    <span>Save shared Reels when sent to @{handleName}.</span>
                  </div>
                  <input
                    type="checkbox"
                    aria-label="Save Instagram Reels"
                    checked={status.preferences.saveReels}
                    disabled={prefBusy || !status.preferences.autoSave}
                    onChange={(e) => void updatePref({ saveReels: e.target.checked })}
                  />
                </div>
                <div className="setting-row">
                  <div className="setting-row-text">
                    <strong>Save Instagram posts</strong>
                    <span>Save shared feed posts when sent to @{handleName}.</span>
                  </div>
                  <input
                    type="checkbox"
                    aria-label="Save Instagram posts"
                    checked={status.preferences.savePosts}
                    disabled={prefBusy || !status.preferences.autoSave}
                    onChange={(e) => void updatePref({ savePosts: e.target.checked })}
                  />
                </div>
                <div className="setting-row">
                  <div className="setting-row-text">
                    <strong>Default cluster</strong>
                    <span>Where newly saved Instagram items land in your library.</span>
                  </div>
                  <select
                    aria-label="Default Instagram cluster"
                    className="ig-select"
                    value={status.preferences.defaultCategoryId ?? ""}
                    disabled={prefBusy}
                    onChange={(e) => void updatePref({ defaultCategoryId: e.target.value || null })}
                  >
                    <option value="">General (Default)</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>{cat.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="ig-activity-wrap">
                <div className="ig-activity-header">
                  <strong>Recent Instagram activity</strong>
                  <button
                    type="button"
                    className="button secondary"
                    disabled={activityLoading}
                    onClick={() => void loadActivity()}
                  >
                    <RefreshCw size={13} /> Refresh
                  </button>
                </div>

                {activityLoading && activity.length === 0 ? (
                  <p className="settings-hint">Loading recent activity...</p>
                ) : activity.length === 0 ? (
                  <p className="settings-hint">
                    No Instagram messages received yet. Share a Reel or post with @{handleName} to test it!
                  </p>
                ) : (
                  <div className="ig-activity-list">
                    {activity.slice(0, 8).map((item) => (
                      <div key={item.id} className="ig-activity-item">
                        <div className="ig-activity-meta">
                          <strong>{item.title || `Instagram ${item.classification}`}</strong>
                          <span>
                            {item.classification} · {new Date(item.receivedAt).toLocaleString()}
                            {item.error ? ` · ${item.error}` : ""}
                          </span>
                        </div>
                        <span className={`ig-status-pill ${item.status === "saved" ? "saved" : item.status === "failed" || item.status === "dead_letter" ? "failed" : ""}`}>
                          {item.status.replace("_", " ")}
                        </span>
                        {item.resourceId && (
                          <button
                            type="button"
                            className="button secondary"
                            onClick={() => navigate(`/library?detail=${encodeURIComponent(item.resourceId!)}`)}
                          >
                            Open
                          </button>
                        )}
                        {item.canRetry && (
                          <button
                            type="button"
                            className="button secondary"
                            disabled={retryingId === item.id}
                            onClick={() => void retryActivity(item.id)}
                          >
                            <RotateCcw size={13} /> Retry
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : isPairingActive && activeExpiresAt ? (
            <div className="ig-pairing-card">
              <div className="ig-pairing-header">
                <div>
                  <strong>One-time pairing code</strong>
                  <span>Expires in {formatCountdown(activeExpiresAt, nowMs)}</span>
                </div>
                <button
                  type="button"
                  className="button secondary"
                  disabled={busy}
                  onClick={() => void loadStatus(false)}
                >
                  <RefreshCw size={14} /> Check status
                </button>
              </div>

              {pairing?.code ? (
                <div className="ig-code-box">
                  <code aria-label="Instagram pairing code">{pairing.code}</code>
                  <button type="button" className="button secondary" onClick={copyCode}>
                    {copied ? <><Check size={14} /> Copied</> : <><Copy size={14} /> Copy</>}
                  </button>
                </div>
              ) : (
                <p className="settings-hint" style={{ margin: "8px 0" }}>
                  A pairing code is active. If you did not copy it, generate a fresh code below.
                </p>
              )}

              <ol className="ig-instructions">
                <li>Copy your one-time code above.</li>
                <li>
                  Open Instagram and send that code as a Direct Message to{" "}
                  <a
                    href={`https://www.instagram.com/${encodeURIComponent(handleName)}/`}
                    target="_blank"
                    rel="noreferrer"
                    className="ig-handle-link"
                  >
                    @{handleName} <ExternalLink size={12} />
                  </a>
                  .
                </li>
                <li>Knowhere will confirm here and reply in your Instagram DM once linked.</li>
              </ol>

              <div className="settings-actions">
                <button type="button" className="button secondary" disabled={busy} onClick={startPairing}>
                  Generate new code
                </button>
                <button type="button" className="button secondary" disabled={busy} onClick={cancelPairing}>
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="setting-row">
              <div className="setting-row-text">
                <strong>Instagram Direct Messages</strong>
                <span>Link your Instagram identity to save shared Reels and posts automatically.</span>
              </div>
              <button type="button" className="button primary" disabled={busy} onClick={startPairing}>
                {busy ? <LoaderCircle className="spin" size={15} /> : <Instagram size={15} />}
                Connect Instagram
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
