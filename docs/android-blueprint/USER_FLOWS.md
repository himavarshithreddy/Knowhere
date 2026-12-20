# User Flows

## 1. Authentication & Onboarding Flow

```mermaid
flowchart TD
    Start["Open App (/)"] --> CheckSession{"GET /api/auth/me"}
    CheckSession -->|200 OK| Dash["/dashboard"]
    CheckSession -->|401| Enter["Enter Screen"]

    Enter -->|Google Sign-In| GPopup["Firebase Google Auth"]
    GPopup --> SessionAPI["POST /api/auth/session"]
    SessionAPI --> Dash

    Enter -->|Type 7-char Coords| CoordsAPI["POST /api/auth/coords/enter"]
    CoordsAPI -->|200 ok| Dash
    CoordsAPI -->|needsEmail| EmailForm["Enter Recovery Email"]
    EmailForm -->|Temp Firebase User + idToken| CoordsAPI

    Enter -->|Forgot Coords| RecEmail["Enter Email -> /recover/prepare"]
    RecEmail -->|Email Link| RecoverScreen["/recover"]
    RecoverScreen -->|New Coords -> /recover/complete| Lib["/library"]
```

---

## 2. Resource Capture & Enrichment Flow

1. User taps **+ FAB** (Dashboard/Library) or **Log discovery** button → `ResourceForm` opens (bottom sheet on mobile).
2. User chooses type (`Link`, `Note`, `Image`, or `PDF`).
   - **Link:** Pasting URL triggers 500ms debounced `/api/metadata/extract` preview.
   - **Image/PDF:** Picking file validates type & ≤ 25 MB.
3. User enters optional description, picks/creates a Cluster, optionally sets a Reminder (`tonight` / `tomorrow` / `day_after` / `custom`) or toggles **Send to Vault** (triggers 4-digit PIN setup if `hasVaultPin === false`).
4. User submits → `POST /api/resources` (+ XHR `/api/resources/:id/upload` for files) → modal closes → toast confirms save → background polling updates AI tags/summary and toasts related discovery count.

---

## 3. Library Browsing, Search & Vault Access

1. User opens **Library** (`/library`) → defaults to **Clusters** grid (`CategoryCard`).
2. Tapping a Cluster opens its filtered resources (`/library?category=<id>`), or user switches to **All discoveries** (`/library?browse=resources`).
3. User filters by Intent, multi-select Tags, or types in Search → results filter in real time and log search analytics after 1.5s.
4. Tapping an unlocked `ResourceCard` opens `ResourceDetail` (`?detail=<id>`).
5. Tapping a **locked** `ResourceCard` opens the 4-digit **Vault PIN** modal → `POST /api/vault/verify` → on `200 OK`, opens `ResourceDetail`.

---

## 4. Mission Tracking Flow

1. User opens **Missions** (`/missions`) → defaults to **Active** tab (`in_progress`).
2. User can quick-toggle completion via the row checkbox or tap a row to open `MissionDetail`.
3. Inside `MissionDetail`, user updates `StatusProgression` (`saved` → `reviewed` → `in_progress` → `completed`), sets `targetDate`, and adds/checks/removes `milestones`.

---

## 5. Soft-Delete, Restore & Account Deletion

- **Trash:** Swiping/clicking Trash sets `deletedAt` and shows an **Undo** toast. In `/trash`, users can **Restore** (`deletedAt: null`), **Delete Forever**, or **Empty Trash**. Items >30 days old are purged automatically at 03:00.
- **Settings:** Users can toggle Light/Dark theme, manage/reorder clusters, reset Vault PIN (which deletes all locked items), export JSON/CSV, sign out, or delete their entire account.
