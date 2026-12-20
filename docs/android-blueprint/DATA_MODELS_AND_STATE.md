# Data Models & State Management

## 1. Shared Schemas & Constants (`shared/src/index.ts`)

| Constant / Type | Exact Definition |
| :--- | :--- |
| `ResourceType` | `"link" \| "note" \| "image" \| "pdf"` |
| `IntentType` | `"unclassified" \| "knowledge" \| "mission"` |
| `ActionStatus` | `"saved" \| "reviewed" \| "in_progress" \| "applied" \| "completed" \| "dormant" \| "archived"` |
| `Density` | `"comfortable" \| "compact"` |
| `ViewMode` | `"grid" \| "list" \| "detail"` |
| `allowedUploadTypes` | `["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf"]` |
| `MAX_UPLOAD_BYTES` | `26214400` (25 MB) |
| `COORDS_PATTERN` | `/^[A-Z]{2}-\d{4}$/` |

### 1.1 `Resource`
- `id: string`, `ownerId: string`, `type: ResourceType`
- `title: string` (max 500), `description: string` (trimmed, max 2000, default `""`), `aiDescription?: string` (max 2000)
- `categoryId: string` (min 1)
- `url?: string`, `noteBody?: string` (max 100,000)
- `fileName?: string`, `fileSize?: number`, `contentType?: string`, `storagePath?: string`, `downloadUrl?: string`
- `metadata?: ExtractedMetadata` (`title`, `description`, `imageUrl`, `faviconUrl`, `siteName`, `author`, `caption`, `tags`, `content`)
- `favorite: boolean` (default `false`), `archived: boolean` (default `false`), `locked: boolean` (default `false`)
- `intentType: IntentType` (default `"unclassified"`), `actionStatus: ActionStatus` (default `"saved"`)
- `lastViewedAt: string | null`, `viewCount: number`, `tags: string[]`, `lastStatusChangeAt: string | null`
- `targetDate?: string | null`, `remindAt?: string | null`
- `milestones: { id: string; text: string; completed: boolean }[]`
- `deletedAt: string | null`, `createdAt: string`, `updatedAt: string`

### 1.2 `Category` & `UserProfile`
- **Category:** `id`, `name` (1–80 chars), `normalizedName`, `order` (int ≥ 0), `isDefault`, `createdAt`, `updatedAt`.
- **UserProfile:** `uid`, `displayName`, `email`, `photoURL` (`string | null`), `onboardingComplete`, `hasVaultPin`, `preferences: { density, view, lastCategoryId? }`, `createdAt`, `updatedAt`.

---

## 2. MongoDB Models & Relationships (`server/src/models/`)

```mermaid
erDiagram
    User ||--o{ Category : "userId = uid"
    User ||--o{ Resource : "userId = uid"
    Category ||--o{ Resource : "categoryId"
    User ||--o{ InteractionEvent : "userId = uid"
    Resource ||--o{ InteractionEvent : "resourceId"
    User ||--o{ SearchEvent : "userId = uid"
    User ||--o{ NotificationLedger : "userId = uid"
    Resource ||--o{ NotificationLedger : "resourceId"
```

1. **`User`:** Stores `uid`, `authProvider` (`"google" | "coords" | "code"`), `accessCodeLookup` (HMAC-SHA256), `accessCodeHash` (bcrypt), `displayName`, `email`, `firebaseUid`, `photoURL`, `onboardingComplete`, `vaultPin`, `preferences`, `pushSubscriptions`.
2. **`Category`:** Unique `{ userId, categoryId }`, indexed `{ userId, normalizedName }`.
3. **`Resource`:** Stores `embedding` (`[Number]`, `select: false` for Atlas `$vectorSearch` `vector_index`) plus all `Resource` fields.
4. **`InteractionEvent`:** `type` ∈ `save | open | complete | rediscover_click | use | build | archive | trash`.
5. **`SearchEvent`:** `query`, `resultsCount`.
6. **`NotificationLedger`:** `tier`, `selectionReason` (14 enum values), `clicked`, `clickedAt`, 90-day TTL index.
7. **`AuthCode`:** PKCE OAuth authorization codes with 10-min TTL (`expiresAt`).

---

## 3. Web Client State Management (`web/src/contexts/`)

| Context | Managed State | Persistence & Sync |
| :--- | :--- | :--- |
| **`AuthContext`** | `user: AuthUser \| null`, `loading: boolean` | Syncs with `/api/auth/me` on mount and Firebase `onAuthStateChanged`; recovery email stored transiently in `localStorage["knowhereRecoveryEmail"]`. |
| **`DataContext`** | `profile`, `categories`, `resources`, `loading`, `error`, `uploadProgress` | Parallel `Promise.all([getProfile, getCategories, getResources])` on `user` change. Optimistic/local updates for `recordView` & category CRUD; background `refresh({ background: true })` after resource mutations. |
| **`ThemeContext`** | `theme: "light" \| "dark"` | Persisted in `localStorage["knowhere-theme"]` (default `"dark"`); sets `data-theme` on `<html>` and `<meta name="theme-color">`. |
| **`ToastContext`** | `toasts: Toast[]` | Ephemeral in-memory queue (auto-dismiss 5000ms unless `duration === 0`); triggers `navigator.vibrate([100, 50, 100])`. |

### 3.1 Additional Client Caching & Offline Behavior
- **Dashboard Module Cache (`Dashboard.tsx`):** `cachedDashboardData` holds `{ userId, data }` in module memory across route switches.
- **Service Worker (`sw.ts`):** Workbox precaches app shell; caches `/api/(categories|resources|me)` via `NetworkFirst` (3s timeout, 50 entries, 7 days). **Note:** There is no offline mutation queue in the current codebase; mutations require network connectivity.
