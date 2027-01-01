import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Archive, BellRing, Download, GripVertical, KeyRound, Lock, Moon, Plus, Trash2, UserRound } from "lucide-react";
import { startRegistration } from "@simplewebauthn/browser";
import { api } from "../lib/api";
import { formatWebAuthnError } from "../lib/webauthnError";
import { useAuth } from "../contexts/AuthContext";
import { useData } from "../contexts/DataContext";
import { SignOutButton } from "../components/SignOutButton";
import { WorkspaceHeaderActions } from "../components/WorkspaceHeaderActions";
import { WorkspaceHeaderMeta } from "../components/WorkspaceHeaderMeta";
import { LogoPreviewModal } from "../components/LogoPreviewModal";
import { InstagramSettingsSection } from "../components/InstagramSettingsSection";
import { useTheme } from "../contexts/ThemeContext";
import { usePageSeo } from "../hooks/usePageSeo";
import { SEO } from "../lib/seo";

export function Settings() {
  const { user, refreshUser, linkGoogleAccount, unlinkGoogleAccount } = useAuth();
  const isCoordsAccount = user?.authProvider === "coords" || user?.authProvider === "code";
  const { theme, setTheme } = useTheme();
  const { profile, categories, resources, addCategory, renameCategory, reorderCategories, removeCategory, refresh } = useData();
  const [newCategory, setNewCategory] = useState("");
  const [message, setMessage] = useState("");
  const [logoPreviewOpen, setLogoPreviewOpen] = useState(false);
  const navigate = useNavigate();
  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean; title: string; description: string; onConfirm: () => void; confirmLabel: string; danger?: boolean;
  }>({ open: false, title: "", description: "", onConfirm: () => {}, confirmLabel: "" });

  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushStatus, setPushStatus] = useState("");
  const [recoveryEmailInput, setRecoveryEmailInput] = useState("");
  const [passkeys, setPasskeys] = useState<Array<{ credentialId: string; deviceName: string; createdAt: string }>>([]);
  const [securityBusy, setSecurityBusy] = useState(false);
  const registrationInProgress = useRef(false);

  useEffect(() => {
    if (!isCoordsAccount) return;
    api.getPasskeys()
      .then((res) => {
        setPasskeys(Array.isArray(res?.passkeys) ? res.passkeys : []);
        setRecoveryEmailInput(res?.recoveryEmail ?? "");
      })
      .catch(() => {});
  }, [isCoordsAccount]);

  useEffect(() => {
    console.log("[Push Settings] Checking service worker and push manager support...");
    if ('serviceWorker' in navigator && 'PushManager' in window) {
      navigator.serviceWorker.getRegistration().then(reg => {
        console.log("[Push Settings] Service worker registration found:", !!reg);
        if (reg) {
          reg.pushManager.getSubscription().then(sub => {
            console.log("[Push Settings] Existing subscription:", sub ? sub.endpoint : "none");
            setPushEnabled(!!sub);
          }).catch(err => {
            console.error("[Push Settings] Error checking subscription:", err);
          });
        }
      }).catch(err => {
        console.error("[Push Settings] Error getting registration:", err);
      });
    } else {
      console.warn("[Push Settings] Service worker or PushManager not supported in this browser.");
    }
  }, []);

  const togglePush = async () => {
    console.log("[Push Settings] togglePush called. Current pushEnabled state:", pushEnabled);
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      console.warn("[Push Settings] Service worker or PushManager not supported.");
      setPushStatus("Push notifications are not supported in this browser.");
      return;
    }
    setPushStatus("Processing...");
    try {
      const reg = await navigator.serviceWorker.ready;
      console.log("[Push Settings] Service worker ready status:", !!reg);
      if (pushEnabled) {
        console.log("[Push Settings] Disabling push notifications...");
        const sub = await reg.pushManager.getSubscription();
        console.log("[Push Settings] Sub to unsubscribe from:", sub ? sub.endpoint : "none");
        if (sub) {
          const unsubscribed = await sub.unsubscribe();
          console.log("[Push Settings] pushManager unsubscribe result:", unsubscribed);
          const apiRes = await api.unsubscribePush(sub.endpoint);
          console.log("[Push Settings] API unsubscribe response:", apiRes);
        }
        setPushEnabled(false);
        setPushStatus("Notifications disabled.");
      } else {
        console.log("[Push Settings] Enabling push notifications, requesting permission...");
        const permission = await Notification.requestPermission();
        console.log("[Push Settings] Notification permission status:", permission);
        if (permission !== 'granted') {
          setPushStatus("Permission denied.");
          return;
        }
        console.log("[Push Settings] Fetching VAPID public key from backend...");
        const { publicKey } = await api.getVapidPublicKey();
        console.log("[Push Settings] VAPID public key received (length):", publicKey?.length);
        if (!publicKey) {
          throw new Error("No public key returned from backend. Check server configuration.");
        }
        const padding = '='.repeat((4 - publicKey.length % 4) % 4);
        const base64 = (publicKey + padding).replace(/\-/g, '+').replace(/_/g, '/');
        const rawData = window.atob(base64);
        const outputArray = new Uint8Array(rawData.length);
        for (let i = 0; i < rawData.length; ++i) {
          outputArray[i] = rawData.charCodeAt(i);
        }
        console.log("[Push Settings] Subscribing via pushManager...");
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: outputArray
        });
        console.log("[Push Settings] Push subscription object created:", sub.endpoint);
        const apiRes = await api.subscribePush(sub);
        console.log("[Push Settings] API subscription response:", apiRes);
        setPushEnabled(true);
        setPushStatus("Notifications enabled!");
      }
    } catch (err: any) {
      console.error("[Push Settings] Error during togglePush:", err);
      setPushStatus("Error: " + err.message);
    }
  };

  usePageSeo({
    title: SEO.settings.title,
    description: SEO.settings.description,
    path: "/settings",
    robots: SEO.settings.robots
  });

  const exportData = async (format: "json" | "csv") => {
    setMessage("Preparing export...");
    try {
      const result = await api.exportLibrary(format);
      const blob = new Blob([result.content], { type: format === "json" ? "application/json" : "text/csv" });
      const anchor = document.createElement("a"); anchor.href = URL.createObjectURL(blob);
      anchor.download = `knowhere-export-${new Date().toISOString().slice(0,10)}.${format}`; anchor.click();
      URL.revokeObjectURL(anchor.href); setMessage("Export downloaded.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Export failed."); }
  };

  return <main id="main-content" className="workspace settings-page">
    <header className="workspace-header">
      <div className="workspace-header-main">
        <WorkspaceHeaderMeta eyebrow="Preferences and data" />
        <h1>Settings</h1>
      </div>
      <WorkspaceHeaderActions />
    </header>

    {message && (
      <div className="settings-banner" role="status">
        <span>{message}</span>
        <button type="button" className="settings-banner-dismiss" onClick={() => setMessage("")} aria-label="Dismiss message">×</button>
      </div>
    )}

    <div className="settings-layout">
      <nav className="settings-nav" aria-label="Settings sections">
        <a href="#settings-account">Account</a>
        {isCoordsAccount && <a href="#settings-security">Passkeys &amp; Recovery</a>}
        <a href="#settings-integrations">Integrations</a>
        <a href="#settings-appearance">Appearance</a>
        <a href="#settings-notifications">Notifications</a>
        <a href="#settings-clusters">Clusters</a>
        <a href="#settings-folders">Vault Folders</a>
        <a href="#settings-export">Export</a>
        <a href="#settings-danger">Danger Zone</a>
      </nav>

      <div className="settings-content">
        <section id="settings-account" className="settings-section">
          <div className="settings-heading">
            <span className="settings-heading-icon"><UserRound /></span>
            <div>
              <h2>Account</h2>
              <p>Your identity and collection.</p>
            </div>
          </div>
          <div className="account-row">
            {user?.photoURL ? (
              <img src={user.photoURL} alt={`${user.displayName}'s avatar`} width="44" height="44" />
            ) : (
              <div className="avatar">{user?.displayName?.[0]}</div>
            )}
            <div className="account-meta">
              <strong>{user?.displayName}</strong>
              <span>{user?.email || "No recovery email set"}</span>
            </div>
            {user?.authProvider === "google"
              ? <span className="verified">Google verified</span>
              : <span className="verified coords">Coords account</span>}
          </div>
          <div className="settings-actions">
            <SignOutButton />
          </div>
        </section>

        {isCoordsAccount && (
          <section id="settings-security" className="settings-section">
            <div className="settings-heading">
              <span className="settings-heading-icon"><KeyRound /></span>
              <div>
                <h2>Passkeys &amp; Recovery</h2>
                <p>Protect your Coords with passkeys and add a recovery email.</p>
              </div>
            </div>

            <form
              className="settings-inline-form"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!recoveryEmailInput.trim()) return;
                setSecurityBusy(true);
                setMessage("");
                try {
                  const res = await api.updateRecoveryEmail(recoveryEmailInput.trim());
                  setRecoveryEmailInput(res.recoveryEmail);
                  await refreshUser();
                  setMessage("Recovery email saved.");
                } catch (err) {
                  setMessage(err instanceof Error ? err.message : "Could not save recovery email.");
                } finally {
                  setSecurityBusy(false);
                }
              }}
            >
              <input
                type="email"
                aria-label="Recovery email (optional)"
                value={recoveryEmailInput}
                onChange={(e) => setRecoveryEmailInput(e.target.value)}
                placeholder="Recovery email (optional)"
              />
              <button className="button secondary" type="submit" disabled={securityBusy || !recoveryEmailInput.trim()}>
                Save email
              </button>
            </form>

            {!user?.email && (
              <p className="settings-hint">
                No recovery email set. Without one, losing all passkeys means permanently losing access to your data.
              </p>
            )}

            <div className="settings-list">
              {passkeys.map((pk) => (
                <div key={pk.credentialId} className="setting-row">
                  <div className="setting-row-text">
                    <strong>{pk.deviceName}</strong>
                    <span>Added {new Date(pk.createdAt).toLocaleDateString()}</span>
                  </div>
                  {passkeys.length > 1 && (
                    <button
                      type="button"
                      className="button secondary"
                      disabled={securityBusy}
                      onClick={async () => {
                        setSecurityBusy(true);
                        try {
                          await api.deletePasskey(pk.credentialId);
                          setPasskeys((prev) => prev.filter((item) => item.credentialId !== pk.credentialId));
                          setMessage("Passkey removed.");
                        } catch (err) {
                          setMessage(err instanceof Error ? err.message : "Could not remove passkey.");
                        } finally {
                          setSecurityBusy(false);
                        }
                      }}
                    >
                      Remove
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="settings-actions">
              <button
                type="button"
                className="button secondary"
                disabled={securityBusy || registrationInProgress.current}
                onClick={async () => {
                  if (registrationInProgress.current) return;
                  registrationInProgress.current = true;
                  setSecurityBusy(true);
                  setMessage("");
                  try {
                    const { challengeId, options } = await api.addPasskeyOptions();
                    const reg = await startRegistration({ optionsJSON: options });
                    const deviceName = navigator.userAgent.includes("Mobile") ? "Mobile Browser" : "Web Browser";
                    const added = await api.addPasskeyVerify(challengeId, reg, deviceName);
                    setPasskeys((prev) => [...prev, added.passkey]);
                    if (user?.uid) window.localStorage.setItem(`knowhere_device_passkey_${user.uid}`, "1");
                    setMessage("Passkey added to this device.");
                  } catch (err) {
                    setMessage(formatWebAuthnError(err, "register"));
                  } finally {
                    setSecurityBusy(false);
                    registrationInProgress.current = false;
                  }
                }}
              >
                <Plus /> Add passkey on this device
              </button>
            </div>

            <div className="setting-row setting-row-divided">
              <div className="setting-row-text">
                <strong>Google Account</strong>
                <span>
                  {user?.linkedGoogleEmail
                    ? `Connected: ${user.linkedGoogleEmail}`
                    : "Link Google so Continue with Google opens this same Coords space."}
                </span>
              </div>
              {user?.linkedGoogleEmail ? (
                <button
                  type="button"
                  className="button secondary"
                  disabled={securityBusy}
                  onClick={async () => {
                    setSecurityBusy(true);
                    setMessage("");
                    try {
                      await unlinkGoogleAccount();
                      setMessage("Google account disconnected.");
                    } catch (err) {
                      setMessage(err instanceof Error ? err.message : "Could not disconnect Google.");
                    } finally {
                      setSecurityBusy(false);
                    }
                  }}
                >
                  Disconnect
                </button>
              ) : (
                <button
                  type="button"
                  className="button secondary"
                  disabled={securityBusy}
                  onClick={async () => {
                    setSecurityBusy(true);
                    setMessage("");
                    try {
                      await linkGoogleAccount();
                      setMessage("Google account connected to this Coords space.");
                    } catch (err) {
                      setMessage(err instanceof Error ? err.message : "Could not connect Google.");
                    } finally {
                      setSecurityBusy(false);
                    }
                  }}
                >
                  Connect Google
                </button>
              )}
            </div>
          </section>
        )}

        <InstagramSettingsSection
          onMessage={(msg) => setMessage(msg)}
          onRequestDisconnect={(confirmFn) => {
            setConfirmDialog({
              open: true,
              title: "Disconnect Instagram",
              description: "Unlink your Instagram account from Knowhere? Previously saved discoveries will stay in your library.",
              confirmLabel: "Disconnect",
              danger: true,
              onConfirm: async () => {
                setConfirmDialog((prev) => ({ ...prev, open: false }));
                await confirmFn();
              },
            });
          }}
        />

        <section id="settings-appearance" className="settings-section">
          <div className="settings-heading">
            <span className="settings-heading-icon"><Moon /></span>
            <div>
              <h2>Appearance</h2>
              <p>Theme and brand assets.</p>
            </div>
          </div>
          <div className="setting-row">
            <div className="setting-row-text">
              <strong>{theme === "dark" ? "Dark mode" : "Light mode"}</strong>
              <span>Switch between Obsidian Archive (dark) and Archival Linen (light).</span>
            </div>
            <div className="settings-segmented" role="group" aria-label="Theme">
              <button
                type="button"
                className={theme === "dark" ? "active" : ""}
                onClick={() => setTheme?.("dark")}
              >
                Dark
              </button>
              <button
                type="button"
                className={theme === "light" ? "active" : ""}
                onClick={() => setTheme?.("light")}
              >
                Light
              </button>
            </div>
          </div>
          <div className="setting-row">
            <div className="setting-row-text">
              <strong>Logo preview</strong>
              <span>Full-screen mark for capturing a PNG favicon.</span>
            </div>
            <button type="button" className="button secondary" onClick={() => setLogoPreviewOpen(true)}>
              Preview logo
            </button>
          </div>
        </section>

        <section id="settings-notifications" className="settings-section">
          <div className="settings-heading">
            <span className="settings-heading-icon">
              <BellRing
                style={{ cursor: "pointer" }}
                onClick={async () => {
                  console.log("[Push Settings] Bell icon clicked. pushEnabled:", pushEnabled);
                  if (!pushEnabled) {
                    console.warn("[Push Settings] Clicked bell icon but push notifications are disabled.");
                    setPushStatus("Push notifications are disabled. Please enable them first using the button below.");
                    return;
                  }
                  try {
                    console.log("[Push Settings] Triggering daily push notification...");
                    setPushStatus("Sending AI notification...");
                    const res = await api.triggerDailyPush();
                    console.log("[Push Settings] Daily push response:", res);
                    if (res.sentCount === 0) {
                      const msg = res.message || "No overdue missions or forgotten items to recommend.";
                      console.log("[Push Settings] 0 notifications sent. Reason:", msg);
                      setPushStatus(`Server succeeded, but sent 0 notifications: ${msg}`);
                    } else {
                      setPushStatus(`AI Notification sent! Check your device. (Sent: ${res.sentCount}, Failed: ${res.failCount || 0})`);
                    }
                  } catch (e: any) {
                    console.error("[Push Settings] Error triggering daily push:", e);
                    setPushStatus("Error: " + e.message);
                  }
                }}
              />
            </span>
            <div>
              <h2>Notifications</h2>
              <p>Daily rediscovery and due-date reminders.</p>
            </div>
          </div>
          <div className="setting-row">
            <div className="setting-row-text">
              <strong>Push Notifications</strong>
              <span>Receive daily reminders for forgotten items and overdue missions.</span>
            </div>
            <div className="settings-actions-inline">
              <button className={`button ${pushEnabled ? "danger" : "primary"}`} onClick={togglePush}>
                {pushEnabled ? "Disable" : "Enable"}
              </button>
            </div>
          </div>
          {pushStatus && <p className="status-message" role="status">{pushStatus}</p>}
          <details className="settings-diagnostics">
            <summary>Diagnostics</summary>
            <div className="settings-diagnostics-body">
              <span>Send a test notification to registered web &amp; Android FCM devices.</span>
              <button
                className="button secondary"
                onClick={async () => {
                  setPushStatus("Sending test notification...");
                  try {
                    const res = await api.sendTestPush();
                    setPushStatus(`Test notification sent! (Delivered: ${res.sentCount}, Failed: ${res.failCount || 0})`);
                  } catch (e: any) {
                    setPushStatus("Error: " + (e?.message || "Failed to send test notification."));
                  }
                }}
              >
                Send Test Notification
              </button>
            </div>
          </details>
        </section>

        <section id="settings-clusters" className="settings-section">
          <div className="settings-heading">
            <span className="settings-heading-icon"><GripVertical /></span>
            <div>
              <h2>Clusters</h2>
              <p>Create, rename, reorder, and manage your clusters.</p>
            </div>
          </div>
          <div className="category-create">
            <input value={newCategory} onChange={(e) => setNewCategory(e.target.value)} placeholder="New cluster name" />
            <button
              className="button primary"
              onClick={async () => {
                if (newCategory.trim()) {
                  await addCategory(newCategory);
                  setNewCategory("");
                }
              }}
            >
              <Plus /> Create
            </button>
          </div>
          <div className="category-list">
            {categories.map((category, index) => (
              <div className="category-row" key={category.id}>
                <GripVertical className="drag-icon" />
                <input
                  defaultValue={category.name}
                  disabled={category.isDefault}
                  onBlur={(e) => e.target.value !== category.name && renameCategory(category.id, e.target.value)}
                />
                <span className="hud-meta">{resources.filter((resource) => resource.categoryId === category.id).length} discoveries</span>
                <div className="reorder-buttons">
                  <button
                    disabled={index === 0}
                    onClick={() => {
                      const next = [...categories];
                      [next[index - 1], next[index]] = [next[index], next[index - 1]];
                      reorderCategories(next);
                    }}
                  >
                    ↑
                  </button>
                  <button
                    disabled={index === categories.length - 1}
                    onClick={() => {
                      const next = [...categories];
                      [next[index + 1], next[index]] = [next[index], next[index + 1]];
                      reorderCategories(next);
                    }}
                  >
                    ↓
                  </button>
                </div>
                {!category.isDefault && (
                  <button
                    className="icon-button danger-text"
                    aria-label={`Delete ${category.name}`}
                    onClick={() => {
                      const general = categories.find((item) => item.isDefault);
                      if (general) {
                        setConfirmDialog({
                          open: true,
                          title: `Delete ${category.name}`,
                          description: "Are you sure? Its resources will move to General.",
                          confirmLabel: "Delete cluster",
                          danger: true,
                          onConfirm: async () => {
                            setConfirmDialog((prev) => ({ ...prev, open: false }));
                            await removeCategory(category.id, general.id);
                          },
                        });
                      }
                    }}
                  >
                    <Trash2 />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        <section id="settings-folders" className="settings-section">
          <div className="settings-heading">
            <span className="settings-heading-icon"><Archive /></span>
            <div>
              <h2>Vault Folders</h2>
              <p>View archived and deleted items.</p>
            </div>
          </div>
          <div className="setting-row">
            <div className="setting-row-text">
              <strong>Archive</strong>
              <span>View your archived discoveries.</span>
            </div>
            <button type="button" className="button secondary" onClick={() => navigate("/archive")}>
              Open Archive
            </button>
          </div>
          <div className="setting-row">
            <div className="setting-row-text">
              <strong>Trash</strong>
              <span>View deleted items and empty trash.</span>
            </div>
            <button type="button" className="button secondary" onClick={() => navigate("/trash")}>
              Open Trash
            </button>
          </div>
        </section>

        <section id="settings-export" className="settings-section">
          <div className="settings-heading">
            <span className="settings-heading-icon"><Download /></span>
            <div>
              <h2>Export</h2>
              <p>Download a portable copy of your full collection.</p>
            </div>
          </div>
          <div className="setting-row">
            <div className="setting-row-text">
              <strong>{resources.length} discoveries</strong>
              <span>Includes clusters, metadata, notes, and file references.</span>
            </div>
            <div className="settings-actions-inline">
              <button className="button secondary" onClick={() => exportData("json")}>Export JSON</button>
              <button className="button secondary" onClick={() => exportData("csv")}>Export CSV</button>
            </div>
          </div>
        </section>

        <section id="settings-danger" className="settings-section settings-section-danger">
          <div className="settings-heading">
            <span className="settings-heading-icon settings-heading-icon-danger"><Lock /></span>
            <div>
              <h2>Vault &amp; Danger Zone</h2>
              <p>Irreversible actions for your vault and account.</p>
            </div>
          </div>
          <div className="setting-row">
            <div className="setting-row-text">
              <strong>Reset Vault PIN</strong>
              <span>Permanently deletes all your locked discoveries. This cannot be undone.</span>
            </div>
            <button
              className="button danger"
              disabled={!profile?.hasVaultPin}
              onClick={() => {
                setConfirmDialog({
                  open: true,
                  title: "Reset Vault PIN",
                  description: "Are you absolutely sure? This will PERMANENTLY DELETE all your locked discoveries and reset your Vault PIN. This cannot be undone.",
                  confirmLabel: "Reset Vault",
                  danger: true,
                  onConfirm: async () => {
                    setConfirmDialog((p) => ({ ...p, open: false }));
                    await api.resetVault();
                    await refresh();
                  },
                });
              }}
            >
              Reset PIN
            </button>
          </div>
          <div className="setting-row">
            <div className="setting-row-text">
              <strong>Permanently delete account</strong>
              <span>Erase your account, clusters, and every saved resource.</span>
            </div>
            <button
              className="button danger"
              onClick={() => {
                setConfirmDialog({
                  open: true,
                  title: "Delete Account",
                  description: "Delete your account and every saved resource? This cannot be undone.",
                  confirmLabel: "Delete account",
                  danger: true,
                  onConfirm: async () => {
                    setConfirmDialog((prev) => ({ ...prev, open: false }));
                    await api.deleteAccount();
                    navigate("/");
                  },
                });
              }}
            >
              <Trash2 /> Delete account
            </button>
          </div>
        </section>
      </div>
    </div>

    <LogoPreviewModal open={logoPreviewOpen} onClose={() => setLogoPreviewOpen(false)} />

    {confirmDialog.open && (
      <div className="settings-modal-backdrop" onClick={() => setConfirmDialog((p) => ({ ...p, open: false }))}>
        <div className="settings-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
          <h3>{confirmDialog.title}</h3>
          <p>{confirmDialog.description}</p>
          <div className="settings-modal-actions">
            <button className="button secondary" onClick={() => setConfirmDialog((p) => ({ ...p, open: false }))}>Cancel</button>
            <button className={`button ${confirmDialog.danger ? "danger" : "primary"}`} onClick={confirmDialog.onConfirm}>
              {confirmDialog.confirmLabel}
            </button>
          </div>
        </div>
      </div>
    )}
  </main>;
}
