# Knowhere Native Android — Visual UI/UX Audit Report

- **Device:** Samsung Galaxy S23 (`SM-S911B`, serial `RZCX51MN7QE`, `1080 × 2340`)
- **Build:** Signed Release APK (`assembleRelease`, installed exclusively for `--user 0`)
- **Screenshots Directory:** `testing/visual-audit/`

## Screens & States Inspected
| # | Screen / State | File | Status |
|---|---|---|---|
| 1 | Dashboard (Dark) | `01_dashboard_dark.png` | PASS |
| 2 | Dashboard (Light) | `13_dashboard_light.png` | PASS |
| 3 | Missions (Dark) — before/after | `02_missions_dark.png` → `15_missions_fixed.png` | FIXED & PASS |
| 4 | Library Clusters (Dark) | `03_library_dark.png` | PASS |
| 5 | Library All Discoveries — before/after | `10_library_all_discoveries.png` → `16_library_all_fixed.png` | FIXED & PASS |
| 6 | Favorites — before/after | `04_favorites_dark.png` → `17_favorites_fixed.png` | FIXED & PASS |
| 7 | Archive (Dark) | `08_archive_dark.png` | PASS |
| 8 | Settings Account (Dark) — before/after | `05_settings_dark.png` → `18_settings_account_fixed.png` | FIXED & PASS |
| 9 | Settings Scrolled / Light | `06_settings_scrolled_dark.png`, `14_settings_light.png` | PASS |
| 10 | Settings Push Diagnostics (FCM) | `19_settings_diagnostics_expanded.png` | PASS |
| 11 | Resource Detail Sheet | `11_resource_detail_dark.png` | PASS |
| 12 | Log Discovery Sheet (FAB) | `12_log_discovery_fab.png` | PASS |
| 13 | Share Sheet Overlay (75% height) | `../evidence/screenshots/share_overlay_75.png` | PASS |

## Defects Found, Fixed & Re-Verified

### 1. Uneven Account Buttons in Settings (`SettingsScreen.kt`)
- **Defect (`05_settings_dark.png`):** `"Delete Account"` wrapped onto two lines inside `OutlinedButton`, making it taller than `"Sign Out"`.
- **Fix:** Added `maxLines = 1, softWrap = false` and `contentPadding = PaddingValues(horizontal = 10.dp, vertical = 10.dp)` to both buttons.
- **Verification (`18_settings_account_fixed.png`):** Both buttons render on a single line with identical height.

### 2. Clipped Filter Chips in Library / Favorites / Archive (`LibraryScreen.kt`)
- **Defect (`04_favorites_dark.png`, `08_archive_dark.png`, `10_library_all_discoveries.png`):** Horizontal scrolling `Row` clipped the 4th chip in half at the right edge.
- **Fix:** Replaced with `FlowRow` (`horizontalArrangement = Arrangement.spacedBy(8.dp)`, `verticalArrangement = Arrangement.spacedBy(4.dp)`).
- **Verification (`16_library_all_fixed.png`, `17_favorites_fixed.png`):** All 6 filter/sort chips (`All intents`, `Knowledge`, `Mission`, `Newest`, `Oldest`, `A-Z`) render cleanly across two rows with zero clipping.

### 3. Clipped Mission Status Chips (`MissionsScreen.kt`)
- **Defect (`02_missions_dark.png`):** `"Completed (0)"` touched the right edge while `"Dormant"` and `"All"` were hidden off-screen.
- **Fix:** Replaced `Row(...horizontalScroll...)` with `FlowRow`.
- **Verification (`15_missions_fixed.png`):** All 5 mission status chips wrap cleanly with consistent spacing.

### 4. Tight Footer Spacing in 2-Column Resource Grid (`ResourceCard.kt`)
- **Defect (`10_library_all_discoveries.png`):** Three `34.dp` quick-action buttons squeezed the cluster label (`"General"` → `"Gen..."`).
- **Fix:** Added `compact = (viewMode == "grid")` to `ResourceQuickActions` (`28.dp` button / `16.dp` icon).
- **Verification (`16_library_all_fixed.png`):** Improved label space (`"Gener..."`) while keeping all 3 quick-action icons aligned and tappable.

## Additional Features Verified
- **Collapsible Push Diagnostics (FCM):** Verified `Diagnostics` → `Hide Diagnostics` toggle in `SettingsScreen.kt` (`19_settings_diagnostics_expanded.png`) wired to `POST /api/push/test` (which now delivers both Web Push and Google FCM via `sendFcmToUser` in `server/src/routes/push.ts`, and is also available under a collapsible `<details>Diagnostics</details>` disclosure in `web/src/pages/Settings.tsx`).
- **Home Screen Widget:** Observed live **Knowhere · Rediscover** widget on the Galaxy S23 Home screen displaying `"Instagram / LINK"`.
