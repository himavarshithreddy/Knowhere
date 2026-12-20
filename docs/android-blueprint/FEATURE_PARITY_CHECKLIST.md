# Feature Parity Checklist

Every feature verified in the Knowhere web application must be checked off for the native Android app.

## 1. Authentication & Account
- [ ] Google Sign-In → `POST /api/auth/session` + persistent cookie
- [ ] Coords (`AA-0000`) auto-format & auto-submit at 7 chars
- [ ] Coords suggestions (`GET /api/auth/coords/suggestions`) + Rescan
- [ ] New Coords registration with recovery email (`POST /api/auth/coords/enter`)
- [ ] Coords recovery request (`POST /api/auth/coords/recover/prepare`)
- [ ] Recovery screen (`/recover` App Link) + new Coords completion
- [ ] Sign Out (2-step confirmation) & Delete Account (`DELETE /api/account`)

## 2. Navigation & Theme
- [ ] 5-tab Bottom Navigation (`Home`, `Missions`, `Library`, `Favorites`, `Settings`)
- [ ] Light (`#E8DFC8`) & Dark (`#10141D`) themes + persistence
- [ ] Nippo & IBM Plex Mono typography

## 3. Resource Capture & Upload
- [ ] Unified `ResourceForm` bottom sheet (`Link`, `Note`, `Image`, `PDF`)
- [ ] Debounced 500ms URL metadata preview (`POST /api/metadata/extract`)
- [ ] Duplicate URL confirmation prompt
- [ ] File picker & upload progress (`≤ 25 MB`, JPEG/PNG/WebP/GIF/PDF)
- [ ] Rollback (`DELETE /api/resources/:id`) if file upload fails
- [ ] Inline Cluster creation
- [ ] Reminder presets (`Tonight`, `Tomorrow`, `Day after`, `Custom`)
- [ ] Send to Vault toggle (with inline 4-digit PIN setup if unset)
- [ ] Background polling for AI tags/summary & related discovery toast

## 4. Library, Search & Organization
- [ ] `Clusters` vs `All discoveries` browse modes
- [ ] `Grid`, `List`, and `Detail` view modes (persisted in `PATCH /api/me`)
- [ ] Filter by Cluster, Intent, and multi-select Tags
- [ ] Sort (`Newest`, `Oldest`, `A-Z`) & real-time search + search analytics (`POST /api/stats/search`)
- [ ] Infinite scroll / pagination (50 items/page)
- [ ] Favorites (`/favorites`), Archive (`/archive`), Trash (`/trash` with Undo, Restore, Empty Trash)

## 5. Resource Detail & Vault
- [ ] View tracking (`POST /api/resources/:id/view` on open & `"use"` on link/file open)
- [ ] Inline editing for Title, Description, Cluster, Intent, Status, Reminder
- [ ] Authenticated file/image/PDF viewing (`/api/files/*`)
- [ ] Tag pill navigation & Similar Discoveries section
- [ ] 4-digit Vault PIN setup, verification modal on locked cards, and Vault Reset

## 6. Dashboard & Missions
- [ ] `IntelligencePanel`, `Transmissions`, `InterestMap`, `Active Missions`, `Broken Promises`, `Opportunities`
- [ ] Missions tabs (`Active`, `Planned`, `Completed`, `Dormant`, `All`)
- [ ] Quick completion checkbox & `MissionDetail` (`StatusProgression`, `targetDate`, `MilestoneChecklist`)

## 7. Settings & Extras
- [ ] Cluster CRUD & reorder (`↑`/`↓`)
- [ ] Export library (`JSON` & `CSV`)
- [ ] Notifications toggle & daily trigger (adapted to Android FCM / `WorkManager`)
- [ ] Native Android Share Sheet (`ACTION_SEND`) for links, text, images, and PDFs
