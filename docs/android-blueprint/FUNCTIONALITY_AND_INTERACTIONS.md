# Functionality & Interactive Element Specifications

## 1. Global & Shell Interactions
| Element | Trigger | Behavior & API | State / Feedback |
| :--- | :--- | :--- | :--- |
| **ThemeToggle** | Click | `toggleTheme()` in `ThemeContext` | Updates `data-theme`, `localStorage`, `<meta theme-color>` |
| **WorkspaceHeaderProfile** | Click | Opens portal popover; `Escape` or outside `pointerdown` closes | Shows Coords/Name, Email, Settings link, 2-step Sign Out |
| **SignOutButton** | Click → Confirm | `logOut()` (`POST /api/auth/logout` + `signOut(auth)`) | Clears `user`, redirects to `/` |
| **Sidebar / MobileNav** | Click | Navigates via React Router; re-clicking `/dashboard` calls `refresh()` + scrolls top | Active indicator bar |
| **Global FAB (`+`)** | Click | Sets `?add=true` (Library) or `formOpen = true` (Dashboard) | Opens `ResourceForm` |

---

## 2. Resource Creation (`ResourceForm.tsx`)
- **Type Selector (`link | note | image | pdf`):** Switches form fields (`url`, `noteBody`, or file dropzone).
- **URL Input (`link`):** 500ms debounced `POST /api/metadata/extract` with stale-request token guard; shows `"Loading preview..."`, ready preview card, or fallback error.
- **File Dropzone (`image | pdf`):** Validates MIME in `allowedUploadTypes` and size `≤ 25 MB`; displays upload progress bar (`uploadProgress` 0–100%).
- **Inline Cluster Create:** `"New cluster"` input + create button → `POST /api/categories` → auto-selects new cluster.
- **Reminder Picker:** `none`, `tonight` (22:00 today), `tomorrow` (11:00 +1d), `day_after` (11:00 +2d), `custom` datetime.
- **Send to Vault Toggle:** If `!profile.hasVaultPin`, opens 4-digit `VaultPinInput` portal → `POST /api/vault/setup` → `refresh()`.
- **Submit:** Checks duplicate URL (`window.confirm`), calls `saveResource` (`POST /api/resources` + optional `POST /api/resources/:id/upload`), closes form, toasts success, polls `GET /api/resources` every 3s (max 12x) for AI tags/description, then fetches `GET /api/interests/:id/related` to toast related count.

---

## 3. Library & Card Interactions (`Library.tsx`, `ResourceCard.tsx`, `ResourceDetail.tsx`)
- **Search Input:** Filters `resources` locally (`searchResources`); after 1500ms debounce calls `POST /api/stats/search`.
- **Card Tap:** If `resource.locked`, opens Vault PIN modal (`POST /api/vault/verify`); on success (or if unlocked), sets `?detail=<id>`.
- **Card Quick Actions (stop propagation):**
  - `Favorite`: `PATCH /api/resources/:id { favorite: !favorite }`.
  - `Archive`: `PATCH /api/resources/:id { archived: !archived }`.
  - `Trash`: `PATCH /api/resources/:id { deletedAt: now }` + Toast with `"Undo"` (`deletedAt: null`).
  - `Restore` (Trash): `PATCH /api/resources/:id { deletedAt: null }`.
  - `Delete Forever` (Trash): `window.confirm` → `DELETE /api/resources/:id`.
- **ResourceDetail Inline Edits:**
  - Opening calls `POST /api/resources/:id/view`.
  - Opening external URL or attachment calls `POST /api/resources/:id/view { type: "use" }`.
  - Title / Description `<textarea>` saves on `onBlur` (Title also on `Enter`).
  - Cluster, Intent, Status, Reminder `<select>`s save immediately via `PATCH /api/resources/:id`.
  - Tag pill click navigates to `/library?tag=<tag>`.
  - Similar Discovery click logs `view { type: "rediscover_click" }` and navigates to `/library?resource=<id>`.

---

## 4. Missions & Dashboard Card Interactions
- **Missions Checkbox (`Missions.tsx`) / Complete (`MissionCard.tsx`):** Calls `updateResource(id, { actionStatus: "completed" | "in_progress" })`.
- **MissionDetail (`MissionDetail.tsx`):**
  - Inline title `onBlur` save.
  - `StatusProgression`: 4 clickable steps (`saved` → `reviewed` → `in_progress` → `completed`).
  - `targetDate` picker: converts `YYYY-MM-DD` to ISO string.
  - `MilestoneChecklist`: Add, toggle checkbox, or delete milestone → `PATCH /api/resources/:id { milestones }`.
- **Dashboard Cards:**
  - `TransmissionCard`: `Mark Reviewed` (`actionStatus: "reviewed"`), `Dismiss` (local removal).
  - `BrokenPromiseCard`: `Start` (`"in_progress"`), `Shelve` (`"archived"`), `Trash` (`deletedAt`).
  - `OpportunityCard`: `Explore` (`"reviewed"`), `Park It` (`"archived"`), `Not Anymore` (`deletedAt`).

---

## 5. Settings Interactions (`Settings.tsx`)
- **Cluster Rename:** Inline input `onBlur` → `PATCH /api/categories/:id`.
- **Cluster Reorder (`↑`/`↓`):** Swaps adjacent items → `PATCH /api/categories/reorder`.
- **Cluster Delete:** Confirm dialog → `DELETE /api/categories/:id { destinationId: general.id }`.
- **Notifications:** Enable/Disable Web Push (`subscribePush` / `unsubscribePush`); `BellRing` icon triggers `POST /api/push/trigger-daily`.
- **Vault Reset:** Confirm dialog → `POST /api/vault/reset` (deletes all locked resources) + `refresh()`.
- **Export:** `GET /api/export?format=json|csv` → triggers file download.
- **Delete Account:** Confirm dialog → `DELETE /api/account` → navigates to `/`.
