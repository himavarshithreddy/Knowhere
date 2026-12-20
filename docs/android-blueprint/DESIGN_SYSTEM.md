# Design System

## 1. Color Tokens (`web/src/styles.css`)

| Token | Dark Theme (`#10141D` default) | Light Theme (`#E8DFC8`) | Semantic Role |
| :--- | :--- | :--- | :--- |
| `--bg` | `#10141d` | `#e8dfc8` | App background |
| `--surface` | `#161b26` | `#ede5d2` | Card / panel surface |
| `--surface-2` | `#1c2330` | `#e0d7c0` | Secondary surface / buttons |
| `--text` | `#e8dfc8` | `#1a2633` | Primary text |
| `--muted` | `#8a95a8` | `#4e5d6c` | Secondary / muted text |
| `--line` | `#2a3140` | `#bbaea1` | Hairline borders / dividers |
| `--primary` / `--accent` | `#d89b4a` | `#2e4f6d` | Primary brand accent / CTA |
| `--accent-strong` | `#e5b06a` | `#3a6288` | Hover / active accent |
| `--secondary` | `#6d7ea8` | `#d67c2f` | Secondary accent |
| `--brand` | `#8d9d6f` | `#5a704c` | Brand mark / positive |
| `--on-accent` | `#10141d` | `#e8dfc8` | Text/icons on accent fills |
| `--danger` | `#c45c54` | `#c45c54` | Destructive / overdue |
| `--success` | `#8d9d6f` | `#8d9d6f` | Completed / verified |
| `--shadow` | `0 20.4px 59.5px rgba(0,0,0,.45)` | `0 20.4px 59.5px rgba(46,79,109,.15)` | Elevated panel shadow |

- **Special Gradients:** `.intelligence-summary-card` uses `linear-gradient(135deg, rgba(168, 85, 247, 0.1) 0%, rgba(59, 130, 246, 0.1) 100%)` with `1px solid rgba(168, 85, 247, 0.2)`.
- **Category Hue:** Dynamic folder accent via `hsl(var(--category-hue) 42% 54%)`.

---

## 2. Typography (`web/index.html`, `styles.css`, `landing.css`)

- **Display / Body Font:** `"Nippo", system-ui, sans-serif` (weights 200, 300, 400, 500, 700).
- **Monospace / HUD / Coords Font:** `"IBM Plex Mono", "SFMono-Regular", Consolas, monospace` (weights 400–700).

| Element | Size | Weight | Tracking / Line Height |
| :--- | :--- | :--- | :--- |
| Workspace `<h1>` | `clamp(28.9px, 3.4vw, 44.2px)` (30px mobile) | 700 | `-0.055em` / `1.0` |
| Detail `<h2>` | `28.9px` | 700 | `-0.04em` |
| Form `<h2>` | `23.8px` | 700 | `-0.03em` |
| Coords Input | `clamp(23.8px, 5.1vw, 34px)` | 700 (Mono) | `0.22em`, uppercase |
| Card Title `<h3>` | `13.6px` | 600 | `-0.02em` / `1.24` (2-line clamp) |
| Card Body `<p>` | `11.05px` | 400 | `1.45` (2-line clamp) |
| Eyebrow / HUD Meta | `9.35px`–`10.2px` | 600–700 (Mono) | `0.08em`–`0.14em`, uppercase |
| Type Badge | `8.5px` | 700 | Capitalize |

---

## 3. Shape, Spacing & Responsive Breakpoints

- **Radii:**
  - `50%` (FAB, mission checkbox, avatars)
  - `84.15px` (badges, pills)
  - `17px`–`20px` (modals, mobile bottom sheets)
  - `10.2px`–`12px` (cards, mission rows, popovers)
  - `7.65px`–`8.5px` (buttons, inputs, chips)
- **Breakpoints:**
  - `>935px`: 217.6px sidebar, 4-column resource grid.
  - `≤935px`: 61.2px icon-only sidebar rail, 3-column grid.
  - `≤595px`: Sidebar hidden, `56px` bottom `MobileNav` shown, `ResourceForm` becomes a bottom sheet (`20px 20px 0 0` radius), `DetailPanel` becomes full-screen, 2-column grid (1-col at `≤480px`), touch targets bumped to `44px–48px`.

---

## 4. Component & Motion Patterns

- **Cards:** `1px solid var(--line)`, `var(--surface)` fill, subtle lift (`-1.7px`) and accent border glow on hover.
- **Buttons:** `35.7px` min-height (`44px` on mobile), `0.98` active scale. Variants: `.primary`, `.secondary`, `.danger`, `.new-resource` (accent pill with glow), `.global-fab` (56px / 52px circle).
- **Vault PIN Boxes:** Four `48px × 60px` (`44px × 56px` ≤400px) monospace boxes with `-2px` focus lift and `0.4s` horizontal shiver on error.
- **Motion:** Respects `prefers-reduced-motion: reduce` (`<MotionConfig reducedMotion="user">`). Uses `cubic-bezier(0.22, 1, 0.36, 1)` ease-out transitions and spring physics (`bounce: 0.4`) on card transitions.
- **Ambient Visuals:** Three.js `CosmicScene` on landing; lightweight 2D `<canvas>` starfield (`WorkspaceAmbient`) on desktop workspace (static gradient fallback on mobile `<768px`).
