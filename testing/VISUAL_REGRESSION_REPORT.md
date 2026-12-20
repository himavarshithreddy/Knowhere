# Visual Regression Report

All screenshots captured on **Samsung Galaxy S23 (`SM-S911B`, 1080×2340)** and visually inspected via `read_file`:

| Screenshot | Screen / State | Visual Findings | Status |
| :--- | :--- | :--- | :---: |
| `enter_screen.png` | Enter (Dark) + Notification Permission Dialog | System dialog properly layered; cosmic starfield & chips visible behind scrim | **PASS** |
| `enter_clean.png` | Enter (Dark Mode `#10141D` / `#D89B4A`) | Crisp typography, 4 live Coords chips, no clipping or overlap | **PASS** |
| `enter_light.png` | Enter (Light Mode `#E8DFC8` / `#2E4F6D`) | Warm parchment palette, moon toggle, high contrast | **PASS** |
| `lifecycle_after_forcestop.png` | Cold launch after `am force-stop` | Persisted Light Mode & fetched fresh Coords (`TE-6399`, etc.) | **PASS** |
| `enter_recover_mode.png` | Recover your Coords (`Forgot your Coords?`) | Clean email input, `Back`, and gold `Send link` CTA | **PASS** |
