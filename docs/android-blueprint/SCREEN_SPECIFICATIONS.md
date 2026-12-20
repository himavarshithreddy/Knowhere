# Screen Specifications

## 1. Enter (`/`, `Enter.tsx`)
- **Purpose:** Product showcase landing page + primary authentication entry.
- **Layout:** Full-bleed Three.js cosmic canvas (`CosmicScene`) + `MouseGlow` + `EnterPageChrome` (4 anchor links: Discover, Intelligence, Search, Missions) + `HeroDock` + 7 scroll-animated marketing sections (`DiscoveriesFlow`, `ClustersMap`, `MemoryNebula`, `ObservatorySearch`, `MissionsControl`, `KnowledgeGalaxy`, `CosmicFooter`).
- **Auth Dock (`EnterAuth`):**
  - **Signed-in state:** Shows `"Welcome back"` + `"Open Collection"` link to `/dashboard` (auto-redirects if `appNavigations <= 1`).
  - **Coords mode (default):** 7-char monospace `coords-input` (`AA-0000`), `"Rescan"` button, 4 selectable `.coords-chip` suggestions, `"Forgot your Coords?"` link, `"or"` divider, `"Continue with Google"` button.
  - **Email mode (new Coords):** Recovery email input, `"Back"`, `"Open"` submit button.
  - **Recover mode:** Email input, `"Back"`, `"Send recovery link"` submit button.
- **States:** Loading (`suggestionsLoading`, `status === "loading"` spinner), `role="status"` info message, `role="alert"` error message.

## 2. Recover (`/recover`, `Recover.tsx`)
- **Purpose:** Complete Coords reset after clicking the Firebase email recovery link.
- **States:**
  - `checking`: Spinner + `"Verifying recovery link…"`.
  - `invalid`: Error alert + `"Back to enter"` link.
  - `needs-email`: Email confirmation form (`"Continue"`).
  - `ready` / `loading`: New 7-char Coords input + 4 suggested Coords chips (`"Rescan"`) + `"Save & enter"` button.

## 3. Dashboard (`/dashboard`, `Dashboard.tsx`)
- **Layout:** `workspace-header` (`eyebrow: "Memory System"`, `<h1>Dashboard</h1>`, `WorkspaceHeaderActions` with ThemeToggle + Profile popover) + scrollable `dashboard-content` + global `+` FAB.
- **Sections (top to bottom):**
  1. `IntelligencePanel` (if `data.intelligence` present): AI summary card, key metrics grid, actionable advice, trends, anomalies, forecasts.
  2. `Transmissions from Knowhere` (if `transmissions.length > 0`): Grid of `TransmissionCard`s (`Mark Reviewed`, `Dismiss`, `Open`).
  3. `Interest Map`: `InterestMap` topic pills with resource counts and recent activity indicator.
  4. `Active Missions`: Grid of `MissionCard`s (or empty state `"No active missions..."`).
  5. `Broken Promises` (if `brokenPromises.length > 0`): Dormant items with `Start`, `Shelve`, `Trash`.
  6. `Opportunities` (if `opportunities.length > 0`): Resurfaced items with `Explore`, `Park It`, `Not Anymore`.
- **Overlays:** `ResourceDetail` (`?detail=`), `ResourceForm` (FAB).

## 4. Missions (`/missions`, `Missions.tsx`)
- **Layout:** `workspace-header` (`"Action Center"`, `<h1>Missions</h1>`) + 5-tab bar (`Active`, `Planned`, `Completed`, `Dormant`, `All`) + `mission-list`.
- **Row Anatomy (`mission-list-item`):** Circular `mission-checkbox` (toggles `completed` / `in_progress`), title (strikethrough when completed), milestone progress bar (`done / total`), `targetDate` badge (`danger` if overdue, `#ffd43b` if today).
- **Empty State:** `<Target />` icon + `"No {tab} missions"`.
- **Overlay:** `MissionDetail` (`?detail=`).

## 5. Library, Favorites, Archive & Trash (`/library`, `/favorites`, `/archive`, `/trash`, `Library.tsx`)
- **Layout:** `workspace-header` (dynamic eyebrow count, optional `"← All clusters"` back button, `<h1>`) + two-cluster `toolbar` + grid/list/detail content + `+` FAB.
- **Toolbar:**
  - Primary: Search input (`"Scan for signals..."`), `"Log discovery"` CTA (or `"Empty Trash"` in Trash mode when non-empty).
  - Filters: `Clusters` / `All discoveries` segmented tabs (Library only), Cluster filter `ToolbarMenu`, Intent filter `ToolbarMenu`, Sort `ToolbarMenu` (`Newest`, `Oldest`, `A-Z`), View toggle (`Grid`, `List`, `Detail`).
- **Content:**
  - `CategoryCard` grid (when browsing Clusters) or `ResourceCard` grid/list (paginated in slices of 50 via `IntersectionObserver`).
  - **States:** 6 `.skeleton-card` loaders, `.error-banner`, contextual `.empty-state`.
- **Overlays:** `ResourceForm` (`?add=true`), `ResourceDetail` (`?detail=`), Vault PIN verification modal (on locked card tap).

## 6. Settings (`/settings`, `Settings.tsx`)
- **Sections:**
  1. **Account:** Avatar, display name, email, `"Google verified"` / `"Coords account"` badge, `SignOutButton`, `"Delete account"`.
  2. **Clusters:** Create cluster input + `"Create"` button; editable list with inline `onBlur` rename, resource count, `↑`/`↓` reorder buttons, and Delete button (disabled on default `"General"`).
  3. **Vault Folders:** `"Open Archive"` (`/archive`), `"Open Trash"` (`/trash`).
  4. **Appearance:** Current theme label + `"Preview logo"` button.
  5. **Notifications:** Clickable `BellRing` (triggers `triggerDailyPush`), `"Enable"` / `"Disable"` Web Push button, status message.
  6. **Vault:** `"Reset PIN"` button (disabled if `!hasVaultPin`).
  7. **Export:** Discovery count + `"Export JSON"` and `"Export CSV"` buttons.
- **Modals:** `LogoPreviewModal` and reusable `confirmDialog`.
