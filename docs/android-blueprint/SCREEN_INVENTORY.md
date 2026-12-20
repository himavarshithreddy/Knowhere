# Screen Inventory

## 1. Route & Screen Hierarchy (`web/src/App.tsx`)

```mermaid
flowchart TD
    Root["/ (Enter)"] -->|Authenticated| Dash["/dashboard (Shell)"]
    Root -->|Forgot Coords| Rec["/recover"]
    Login["/login"] -->|Redirect| Root
    Welcome["/welcome"] -->|Redirect| Dash

    subgraph Shell["Authenticated Shell (RequireAuth + DataProvider + Sidebar + MobileNav)"]
        Dash["/dashboard — Dashboard"]
        Miss["/missions — Missions"]
        Lib["/library — Library (Clusters / All)"]
        Fav["/favorites — Favorites"]
        Arch["/archive — Archive"]
        Trash["/trash — Trash"]
        Set["/settings — Settings"]
    end
```

---

## 2. Complete Screen & Modal Inventory

| Screen / Overlay | Route / Trigger | Guard | Purpose |
| :--- | :--- | :--- | :--- |
| **Enter** (`Enter.tsx`) | `/` | Public (`GuestOnly` defined, unused) | Cosmic landing page + Coords / Google sign-in |
| **Recover** (`Recover.tsx`) | `/recover` | Public | Verify Firebase email link & set new Coords |
| **Dashboard** (`Dashboard.tsx`) | `/dashboard` | `RequireAuth` | AI intelligence, Transmissions, Interest Map, Active Missions, Broken Promises, Opportunities |
| **Missions** (`Missions.tsx`) | `/missions` | `RequireAuth` | Tabbed mission tracker (`Active`, `Planned`, `Completed`, `Dormant`, `All`) |
| **Library** (`Library.tsx`) | `/library` | `RequireAuth` | Browse Clusters or All discoveries, filter/sort/search, view modes |
| **Favorites** (`Library.tsx` `mode="favorites"`) | `/favorites` | `RequireAuth` | Filtered view of `favorite: true` resources |
| **Archive** (`Library.tsx` `mode="archive"`) | `/archive` | `RequireAuth` | Filtered view of `archived: true` resources |
| **Trash** (`Library.tsx` `mode="trash"`) | `/trash` | `RequireAuth` | Soft-deleted resources (`deletedAt != null`) with Restore / Empty Trash |
| **Settings** (`Settings.tsx`) | `/settings` | `RequireAuth` | Account, Clusters CRUD/reorder, Folders, Theme, Push, Vault Reset, Export |
| **ResourceForm** (Modal / Bottom Sheet) | `?add=true` or Dashboard FAB | Inside Shell | Create `link`, `note`, `image`, or `pdf` resource |
| **ResourceDetail** (Drawer / Full-Screen) | `?detail=<id>` | Inside Shell | View/edit resource, metadata, tags, Vault lock, reminders, similar items |
| **MissionDetail** (Drawer / Full-Screen) | `?detail=<id>` on `/missions` | Inside Shell | Edit mission title, `StatusProgression`, `targetDate`, `MilestoneChecklist` |
| **Vault PIN Modal** (Portal) | Clicking locked card or "Send to Vault" | Inside Shell | 4-digit `VaultPinInput` for setup or verification |
| **LogoPreviewModal** | Settings → "Preview logo" | Inside Settings | Interactive brand mark preview |
| **Confirm Dialog** | Settings (Delete account / Cluster / Reset Vault) | Inside Settings | Destructive action confirmation |

---

## 3. Navigation Structure

### 3.1 Desktop Sidebar (`Sidebar.tsx`, >595px; collapsed icon rail ≤935px)
1. **Brand Header:** `BrandMark` + `"Knowhere"`
2. **Primary Nav:** `Dashboard` (`/dashboard`), `Missions` (`/missions`), `Library` (`/library`), `Favorites` (`/favorites`)
3. **Clusters List:** Dynamic sorted links to `/library?category=<id>`
4. **Secondary Nav:** `Archive` (`/archive`), `Trash` (`/trash`), `Settings` (`/settings`)

### 3.2 Mobile Bottom Navigation (`MobileNav` in `App.tsx`, ≤595px)
5 fixed tabs: `Home` (`/dashboard`), `Missions` (`/missions`), `Library` (`/library`), `Favorites` (`/favorites`), `Settings` (`/settings`). *(Note: `Archive` and `Trash` are accessed via Settings → Vault Folders on mobile.)*
