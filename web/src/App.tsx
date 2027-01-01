import { type ReactNode, useEffect, useLayoutEffect, Suspense, lazy } from "react";
import { BrowserRouter, NavLink, Navigate, Outlet, Route, Routes, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { startRegistration } from "@simplewebauthn/browser";
import { api } from "./lib/api";
import { BookOpen as BookOpenIcon, Compass as CompassIcon, Heart as HeartIcon, Settings as SettingsGearIcon, Target as TargetIcon } from "lucide-react";
import { AppLoader } from "./components/AppLoader";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { DataProvider, useData } from "./contexts/DataContext";
import { useToast } from "./contexts/ToastContext";
import { trackNavigation } from "./lib/navigation";
import { registerSW } from "virtual:pwa-register";
import "./styles.css";

const Enter = lazy(() => import("./pages/Enter").then(m => ({ default: m.Enter })));

const Recover = lazy(() => import("./pages/Recover").then(m => ({ default: m.Recover })));
const PrivacyPolicy = lazy(() => import("./pages/LegalPages").then(m => ({ default: m.PrivacyPolicy })));
const TermsAndConditions = lazy(() => import("./pages/LegalPages").then(m => ({ default: m.TermsAndConditions })));
const DataDeletion = lazy(() => import("./pages/LegalPages").then(m => ({ default: m.DataDeletion })));
const ContactPage = lazy(() => import("./pages/LegalPages").then(m => ({ default: m.ContactPage })));
const Dashboard = lazy(() => import("./pages/Dashboard").then(m => ({ default: m.Dashboard })));
const Missions = lazy(() => import("./pages/Missions").then(m => ({ default: m.Missions })));
const Library = lazy(() => import("./pages/Library").then(m => ({ default: m.Library })));
const Settings = lazy(() => import("./pages/Settings").then(m => ({ default: m.Settings })));

function LocationTracker() {
  const location = useLocation();
  useLayoutEffect(() => {
    trackNavigation(location.key);
  }, [location.key]);
  return null;
}

function PwaUpdater() {
  const { addToast } = useToast();
  useEffect(() => {
    const updateSW = registerSW({
      onNeedRefresh() {
        addToast({
          message: "New update available!",
          type: "info",
          duration: 0,
          action: {
            label: "Reload",
            onClick: () => updateSW(true),
          },
        });
      },
      onOfflineReady() {
        // Silently ready for offline
      },
    });
  }, [addToast]);
  return null;
}

function PostAuthRedirect() {
  return <Navigate to="/dashboard" replace />;
}

function LoginRedirect() {
  const [searchParams] = useSearchParams();
  return <Navigate to={`/?${searchParams.toString()}`} replace />;
}

function GuestOnly({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <AppLoader />;
  if (user) return <DataProvider><PostAuthRedirect /></DataProvider>;
  return children;
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <AppLoader />;
  if (!user) return <Navigate to="/" replace />;
  return children;
}

function CoordsSecurityNudges() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    if (!user) return;
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz && window.sessionStorage.getItem(`knowhere_tz_${user.uid}`) !== tz) {
        window.sessionStorage.setItem(`knowhere_tz_${user.uid}`, tz);
        void api.updateProfile({ timezone: tz }).catch(() => {});
      }
    } catch { /* ignore */ }
  }, [user]);

  useEffect(() => {
    if (!user || (user.authProvider !== "coords" && user.authProvider !== "code")) return;
    const now = Date.now();

    // 1. Secondary/additional device passkey prompt (optional, non-blocking)
    const deviceKey = `knowhere_device_passkey_${user.uid}`;
    const dismissKey = `knowhere_device_passkey_dismissed_${user.uid}`;
    const lastDismissed = Number(window.localStorage.getItem(dismissKey) || 0);
    if (!window.localStorage.getItem(deviceKey) && now - lastDismissed > 7 * 86_400_000) {
      window.localStorage.setItem(dismissKey, String(now));
      addToast({
        message: "Add a passkey on this device for faster, safer sign-in?",
        type: "info",
        duration: 10000,
        action: {
          label: "Add passkey",
          onClick: async () => {
            try {
              const { challengeId, options } = await api.addPasskeyOptions();
              const reg = await startRegistration({ optionsJSON: options });
              const deviceName = navigator.userAgent.includes("Mobile") ? "Mobile Browser" : "Web Browser";
              await api.addPasskeyVerify(challengeId, reg, deviceName);
              window.localStorage.setItem(deviceKey, "1");
              addToast({ message: "Passkey added on this device.", type: "success" });
            } catch {
              // User cancelled or device unsupported; snoozed for 7 days
            }
          },
        },
      });
    }

    // 2. Occasional reminder (every 15 days) if recovery email is not set
    if (!user.email) {
      const neverKey = `knowhere_recovery_nudge_never_${user.uid}`;
      if (window.localStorage.getItem(neverKey) === "1") return;
      const nudgeKey = `knowhere_recovery_nudge_${user.uid}`;
      const lastNudge = Number(window.localStorage.getItem(nudgeKey) || 0);
      if (now - lastNudge > 15 * 86_400_000) {
        window.localStorage.setItem(nudgeKey, String(now));
        addToast({
          message: "Add a recovery email in Settings so you don't lose your data if you lose your passkeys.",
          type: "info",
          duration: 10000,
          action: {
            label: "Settings",
            onClick: () => navigate("/settings"),
          },
          secondaryAction: {
            label: "Don't remind again",
            onClick: () => window.localStorage.setItem(neverKey, "1"),
          },
        });
      }
    }
  }, [user, addToast, navigate]);

  return null;
}

function Shell() {
  const { profile, loading, error, refresh } = useData();

  if (loading) return <AppLoader message="Docking at Knowhere..." />;
  if (!profile) {
    return (
      <div className="app-loader">
        <p className="form-error" role="alert">{error || "Could not load your workspace."}</p>
        <button type="button" className="button primary" onClick={() => void refresh()}>
          Retry
        </button>
      </div>
    );
  }

  return <div className="app-shell">
    <CoordsSecurityNudges />
    <Suspense fallback={null}>
      <ShellAmbient />
    </Suspense>
    <Suspense fallback={null}>
      <ShellSidebar />
    </Suspense>
    <Outlet />
    <MobileNav />
  </div>;
}

function AppRoutes() {
  return <DataProvider>
    <Suspense fallback={<AppLoader message="Loading workspace..." />}>
      <Routes>
        <Route element={<Shell />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/missions" element={<Missions />} />
          <Route path="/library" element={<Library />} />
          <Route path="/favorites" element={<Library mode="favorites" />} />
          <Route path="/archive" element={<Library mode="archive" />} />
          <Route path="/trash" element={<Library mode="trash" />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Route>
      </Routes>
    </Suspense>
  </DataProvider>;
}

const ShellAmbient = lazy(() => import("./components/WorkspaceAmbient").then(m => ({ default: m.WorkspaceAmbient })));
const ShellSidebar = lazy(() => import("./components/Sidebar").then(m => ({ default: m.Sidebar })));
const CustomCursor = lazy(() => import("./components/CustomCursor").then(m => ({ default: m.CustomCursor })));

function MobileNav() {
  return <nav className="mobile-nav">
    <NavLink to="/dashboard"><CompassIcon /><span>Home</span></NavLink>
    <NavLink to="/missions"><TargetIcon /><span>Missions</span></NavLink>
    <NavLink to="/library"><BookOpenIcon /><span>Library</span></NavLink>
    <NavLink to="/favorites"><HeartIcon /><span>Favorites</span></NavLink>
    <NavLink to="/settings"><SettingsGearIcon /><span>Settings</span></NavLink>
  </nav>;
}

export default function App() {
  return <BrowserRouter>
    <LocationTracker />
    <PwaUpdater />
    <Suspense fallback={null}><CustomCursor /></Suspense>
    <AuthProvider>
      <Routes>
        <Route path="/" element={
          <Suspense fallback={null}>
            <Enter />
          </Suspense>
        } />
        <Route path="/*" element={
          <Suspense fallback={<AppLoader />}>
            <Routes>
              <Route path="/recover" element={<Recover />} />
              <Route path="/privacy" element={<PrivacyPolicy />} />
              <Route path="/privacy-policy" element={<Navigate to="/privacy" replace />} />
              <Route path="/terms" element={<TermsAndConditions />} />
              <Route path="/terms-and-conditions" element={<Navigate to="/terms" replace />} />
              <Route path="/data-deletion" element={<DataDeletion />} />
              <Route path="/user-data-deletion" element={<Navigate to="/data-deletion" replace />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/login" element={<LoginRedirect />} />
              <Route path="/welcome" element={<Navigate to="/dashboard" replace />} />
              <Route path="/*" element={<RequireAuth><AppRoutes /></RequireAuth>} />
            </Routes>
          </Suspense>
        } />
      </Routes>
    </AuthProvider>
  </BrowserRouter>;
}
