# UI/UX Design Specification & Design System

**Product:** RONA v2 · **Identity name:** _Calm Light_
**Document status:** 1.0 · 2026-09-23 · Owner: RONA maintainer (single-developer project, PRD A-03)
**Related:** [README](README.md) · [PRD](PRD.md) (`REQ-DSN-*`, `REQ-UIK-*`, `REQ-A11Y-*`, `REQ-I18-*`) · [User Journey & Flow](User-Journey-and-Flow.md) · [SRS](SRS.md)

> **What is new in this document:** the visual identity of RONA is **replaced** (owner decision D-13). This spec defines the new brand mark, colour, typography, components, layouts and accessibility rules. It is built from the owner's brief: **Lightroom (cloud) as reference — simple, elegant, easy to use, easy to read, comfortable to look at for hours; name RONA stays; logo to be designed; dark and light themes with equal weight; Indonesian copy in a casual tone.**
>
> All visuals in this document are **generated concept renders** (SVG/PNG in `assets/`) that use the real tokens below. They are a design target, not screenshots. Text in the previews uses a fallback font; the product uses Inter.

---

## 1. Design direction

### 1.1 Brief

| Owner input                               | Design consequence                                                                                                      |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Reference: Lightroom (cloud), not Classic | A **single, uncluttered edit panel** with collapsible sections, a slim tool rail, a filmstrip, and a quiet grid.        |
| "Simple, elegant, easy to use"            | Few controls visible by default (progressive disclosure), predictable positions, one primary action per screen.         |
| "Easy to see, comfortable for hours"      | Soft neutral surfaces (no pure black or pure white), generous spacing, no thin low-contrast text, no decorative motion. |
| Dark **and** light with equal weight      | Both themes are designed, tested and screenshot-verified; neither is a derivative of the other.                         |
| Name stays **RONA**; logo missing         | New mark designed here (§2).                                                                                            |
| Casual Indonesian                         | Friendly "kamu" register; short sentences; no slang (§8).                                                               |

### 1.2 Principles

| ID   | Principle                                   | Meaning in practice                                                                                                                                  |
| ---- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| DP-1 | **The photo is the interface**              | Chrome is quiet: neutral greys, hairline borders, no gradients on panels. The only saturated colour in the UI is the accent (and the user's photos). |
| DP-2 | **Neutral means neutral**                   | All chrome greys are pure neutrals (R=G=B). A tinted UI biases how colour is judged while editing.                                                   |
| DP-3 | **Show less, reveal on demand**             | Edit panel opens _Light_ only; other sections are collapsed. Advanced tools live inside their section, not beside it.                                |
| DP-4 | **Readable for hours**                      | Body 14 px, minimum text 12 px, tabular numerals for all readouts, ≥ 6:1 contrast for secondary text.                                                |
| DP-5 | **One accent, used sparingly**              | Accent = active, selected, primary action, live value. Never decoration.                                                                             |
| DP-6 | **Predictable and consistent**              | Same control, same look, same position on every screen. Help and settings are always in the top bar.                                                 |
| DP-7 | **Calm motion**                             | Short fades and 2–4% scale; no bloom, no rotation, no parallax. Everything honours reduced motion.                                                   |
| DP-8 | **Fast by design**                          | One font family, no blur/backdrop filters, no heavy shadows, transitions on `opacity`/`transform` only — decisions that also help low-end devices.   |
| DP-9 | **Accessible and bilingual from the start** | Every component ships with keyboard behaviour, ARIA, a focus state, and English + Indonesian copy that fits.                                         |

### 1.3 What is borrowed and what is not

The qualities of Lightroom that users value — restraint, clear hierarchy, and content-first layout — are **principles**, not assets. RONA does **not** copy Adobe's icons, artwork, colours, layout pixel-for-pixel, or naming. The mark, wordmark, palette values, component shapes and copy here are original.

### 1.4 Concept renders

| Develop — dark                                            | Develop — light                                             |
| --------------------------------------------------------- | ----------------------------------------------------------- |
| ![Develop, dark](assets/mockups/develop-desktop-dark.png) | ![Develop, light](assets/mockups/develop-desktop-light.png) |

| Library — dark                                            | Library — light                                             |
| --------------------------------------------------------- | ----------------------------------------------------------- |
| ![Library, dark](assets/mockups/library-desktop-dark.png) | ![Library, light](assets/mockups/library-desktop-light.png) |

| Mobile Develop — dark                                   | Mobile Develop — light                                    |
| ------------------------------------------------------- | --------------------------------------------------------- |
| ![Mobile, dark](assets/mockups/develop-mobile-dark.png) | ![Mobile, light](assets/mockups/develop-mobile-light.png) |

Source SVGs are beside each PNG. The renders were produced from the tokens in §3 by a script, so they stay consistent with the spec.

## 2. Brand identity

![RONA identity overview](assets/brand/brand-overview.png)

### 2.1 Name and voice

- Product name: **RONA** in running text; the wordmark sets it in lowercase, "rona" (ADR-0036).
- Origin: _rona_ is Indonesian for the tint or glow of a colour — what the app is about. Voice: calm, precise, friendly.
- Tagline (EN): _Professional photo editing. In your browser. Nothing leaves your device._
- Tagline (ID): _Edit foto profesional, langsung di browser. Fotomu tetap di perangkatmu._

### 2.2 Mark

**Concept — "frame and light"** (ADR-0035). A soft-cornered square frame is the original photo, which RONA never changes; an ember circle on its top-right corner, with a clear gap between them, is the edit — the _rona_, a flush of colour. One shape says "non-destructive". It reads at 16 px, works in one colour, and fills a square icon.

| Part             | Specification                                                                                                                                           |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Geometry         | 256-unit canvas, fitted into a centred 204-unit box; frame and light from `markGeometry()` in `scripts/build-brand.ts` (`MAIN`)                         |
| Small cut        | Below 32 px (`SMALL`): wider gap so the light never merges into the frame; `RonaMark` switches automatically                                            |
| Colour (primary) | Frame in text colour (Ink `#111111` on light, Paper `#F4F4F5` on dark); light always **Ember** `#E5533D` (`--brand-*` tokens, never themed)             |
| Monochrome       | Frame and light in one colour (`rona-mark-mono.svg`, uses `currentColor`; `RonaMark mono`)                                                              |
| Contrast         | Ember is 5.1:1 on ink and 3.7:1 on white: fine for the mark and large accents, never for body text                                                      |
| Clear space      | At least the light's radius (about a quarter of the mark's height) on every side                                                                        |
| Minimum size     | Mark 16 px (small cut below 32 px); horizontal lockup 24 px high; stacked lockup 64 px high                                                             |
| Never            | Recolour the frame or put ember anywhere but the light, close the gap, move the light, add gradients/shadows/outlines, stretch, use on busy photo areas |

### 2.3 Wordmark and lockups

The wordmark is an **outlined** soft lowercase "rona" (ADR-0036: x-height 100, monoline stroke 19, round terminals that echo the frame's soft corners, the o and the a's bowl as rings), so it needs **no font file** and renders identically everywhere. Lockups: **horizontal** (mark + wordmark, x-height 125 beside the 256 mark) for headers and documents; **stacked** for narrow or square spaces. In the app, the top bar shows the mark alone (22 px, small cut) next to the project name, and Welcome shows the mark over the wordmark.

### 2.4 App icon, favicon, PWA

| Asset            | File                                                                                                                  | Notes                                                                      |
| ---------------- | --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| App icon (any)   | `assets/brand/rona-app-icon.svg`, `png/icon-192.png`, `png/icon-512.png`                                              | Ink tile, rounded (22% radius), paper frame, ember light                   |
| Maskable         | `rona-app-icon-maskable.svg`, `png/icon-maskable-192.png`, `png/icon-maskable-512.png`                                | Full-bleed ink; mark stays inside the 80% safe zone                        |
| Apple touch icon | `png/apple-touch-icon-180.png`                                                                                        | Full bleed (iOS rounds the corners)                                        |
| Favicon          | `rona-favicon.svg`, `png/favicon-16.png`, `-32.png`, `-48.png`                                                        | Ink tile with the small cut, so it reads on light and dark tabs            |
| Logo files       | `rona-mark*.svg`, `rona-mark-small*.svg`, `rona-wordmark*.svg`, `rona-logo-horizontal*.svg`, `rona-logo-stacked*.svg` | `-on-dark` variants for dark surfaces; `brand-overview.png` shows them all |

Manifest and meta: `background_color` = `#1C1C1C`; `theme_color` = `#1C1C1C`; add `<meta name="theme-color">` twice with `media="(prefers-color-scheme: light)"` → `#F3F3F3` and `dark` → `#1C1C1C`. **`pnpm brand`** (`scripts/build-brand.ts`) draws every file above from one geometry; **`pnpm icons`** copies the icons into `public/` (REQ-DSN-006).

### 2.5 Boot and loading

The boot splash shows the **mark fading in over `--bg`** (no rotation) with a thin determinate/indeterminate line beneath. Route loaders reuse the same mark. Skeletons use a static tone (`--surface-2`) with a slow 1.2 s opacity pulse, disabled under reduced motion.

## 3. Design tokens

Tokens are CSS variables, mapped to Tailwind 4 utilities with `@theme inline` (REQ-DSN-001, SRS-UIK-006). Components must never contain colour literals.

### 3.1 Neutral surfaces and text

![Neutral palette](assets/mockups/palette-neutrals.png)

| Token             | Dark      | Light     | Use                                              |
| ----------------- | --------- | --------- | ------------------------------------------------ |
| `--bg`            | `#1C1C1C` | `#F3F3F3` | App background                                   |
| `--surface-1`     | `#232323` | `#FAFAFA` | Panels, top bar, sidebars                        |
| `--surface-2`     | `#2C2C2C` | `#FFFFFF` | Fields, cards, popovers                          |
| `--surface-3`     | `#363636` | `#EDEDED` | Hover, chips, pressed                            |
| `--canvas`        | `#141414` | `#E6E6E6` | Photo stage (behind the image)                   |
| `--border`        | `#3B3B3B` | `#DADADA` | Decorative hairlines (not relied on for meaning) |
| `--border-strong` | `#7A7A7A` | `#8C8C8C` | Control boundaries, slider tracks                |
| `--fg`            | `#EDEDED` | `#1D1D1D` | Primary text and icons                           |
| `--fg-muted`      | `#A8A8A8` | `#5A5A5A` | Secondary text, inactive icons                   |
| `--fg-subtle`     | `#939393` | `#6B6B6B` | Placeholders, disabled hints                     |

### 3.2 Accent and semantic colour

| Token           | Dark                                                       | Light                                                      | Use                                                     |
| --------------- | ---------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------- |
| `--accent`      | `#FF8F5E`                                                  | `#B9471B`                                                  | Primary action, selection ring, active tool, live value |
| `--accent-fg`   | `#0A1830`                                                  | `#FFFFFF`                                                  | Text/icons on an accent fill                            |
| `--accent-soft` | `color-mix(in oklab, var(--accent) 20%, var(--surface-1))` | `color-mix(in oklab, var(--accent) 14%, var(--surface-1))` | Selected rows, active segment (text on it is `--fg`)    |
| `--success`     | `#4CC38A`                                                  | `#1B7A4B`                                                  | Success text/icons                                      |
| `--warning`     | `#E5B04A`                                                  | `#8A5A00`                                                  | Warning text/icons                                      |
| `--danger`      | `#FF7A72`                                                  | `#C2302A`                                                  | Errors, destructive actions                             |
| `--focus-outer` | `#FFFFFF`                                                  | `#111111`                                                  | Outer ring of the focus indicator                       |
| `--focus-inner` | `#0B0B0B`                                                  | `#FFFFFF`                                                  | Inner ring (separates the ring from the element)        |

**Accent picker** (Settings ▸ Appearance). Only `--accent` changes; neutrals never do.

| Accent id                       | Dark      | Light     | Contrast as text/icon on `--surface-1` (dark / light) | On-accent text contrast (dark / light) |
| ------------------------------- | --------- | --------- | ----------------------------------------------------- | -------------------------------------- |
| `ember` (**default**, ADR-0035) | `#FF8F5E` | `#B9471B` | 6.99 / 5.06                                           | 7.88 / 5.28                            |
| `blue`                          | `#6EA8FF` | `#1D63E0` | 6.52 / 5.14                                           | 7.34 / 5.37                            |
| `violet`                        | `#A78BFA` | `#6A3FD6` | 5.78 / 6.11                                           | 7.04 / 6.37                            |
| `emerald`                       | `#4CC38A` | `#16794A` | 7.10 / 5.20                                           | 8.65 / 5.43                            |
| `rose`                          | `#FF7A9C` | `#C6285C` | 6.37 / 5.21                                           | 7.77 / 5.44                            |

Migration of stored preferences (SRS-DSN-005): the five ids above load as-is; a missing or unknown id maps to `ember`. The UI's ember is tuned from the brand's `#E5533D` for text contrast and kept at a hue of about 17°, apart from `--danger` (about 3°), so a primary action never reads as a destructive one.

**Colour labels** (Red, Yellow, Green, Blue, Purple). Dots are ≥ 3:1 against panels in both themes and are **never the only carrier of meaning**: each label has an accessible name and appears as text in menus and the Info panel.

| Label  | Dark      | Light     | Contrast on `--surface-1` (dark / light) |
| ------ | --------- | --------- | ---------------------------------------- |
| Red    | `#FF6B63` | `#D3302A` | 5.64 / 4.76                              |
| Yellow | `#F2C94C` | `#A87800` | 9.90 / 3.76                              |
| Green  | `#4CC38A` | `#1B7A4B` | 7.10 / 5.12                              |
| Blue   | `#6EA8FF` | `#1D63E0` | 6.52 / 5.14                              |
| Purple | `#B48CFF` | `#7A3FD0` | 6.09 / 5.83                              |

### 3.3 Verified contrast (WCAG 2.2)

Ratios were calculated from the hex values above. Requirement: text ≥ 4.5:1, UI components and graphics ≥ 3:1.

| Pair                                                    | Dark               | Light              | Rule     |
| ------------------------------------------------------- | ------------------ | ------------------ | -------- |
| `--fg` on `--surface-1`                                 | 13.42              | 16.15              | ≥ 4.5 ✅ |
| `--fg-muted` on `--surface-1` / `--surface-3`           | 6.61 / 5.08        | 6.61 / 5.89        | ≥ 4.5 ✅ |
| `--fg-subtle` (placeholder) on `--surface-2`            | 4.55               | 5.33               | ≥ 4.5 ✅ |
| `--accent` on `--surface-1` (text/icon)                 | 6.99               | 5.06               | ≥ 4.5 ✅ |
| `--accent-fg` on `--accent` (button)                    | 7.88               | 5.28               | ≥ 4.5 ✅ |
| `--border-strong` on `--surface-1` / `--surface-2`      | 3.66 / 3.25        | 3.22 / 3.36        | ≥ 3 ✅   |
| `--accent` vs `--canvas` (selection ring)               | 8.20               | 4.23               | ≥ 3 ✅   |
| `--success` / `--warning` / `--danger` on `--surface-1` | 7.10 / 7.96 / 6.20 | 5.12 / 5.68 / 5.37 | ≥ 4.5 ✅ |

`--border` is deliberately faint (≈ 1.3–1.4:1) and **decorative only**: no control relies on it to be identifiable. Text on `--accent-soft` uses `--fg` (accent-coloured text there would fall below 4.5:1). The pipeline **shall** re-run these calculations in CI whenever tokens change (SRS-A11-004).

### 3.4 Typography

**One family: Inter Variable**, self-hosted, weight axis only (400–700). Numbers use `font-variant-numeric: tabular-nums`, so readouts (EV, f-stop, ISO, dimensions, zoom) stay aligned **without a monospace font**. This removes two of the three v1.3.0 font files (Space Grotesk, JetBrains Mono) — less to download, cache and render on low-end devices (DP-8).

| Style      | Size / line | Weight  | Use                                                          |
| ---------- | ----------- | ------- | ------------------------------------------------------------ |
| `display`  | 28 / 34     | 600     | Welcome hero only                                            |
| `title`    | 18 / 26     | 600     | Dialog titles, empty states                                  |
| `title-sm` | 16 / 24     | 600     | Panel titles ("Edit")                                        |
| `label`    | 13.5 / 20   | 600     | Section headers, buttons                                     |
| `body`     | 14 / 20     | 400     | Default text, list rows                                      |
| `control`  | 13 / 18     | 500     | Chips, tabs, menu items                                      |
| `caption`  | 12 / 16     | 400–500 | Secondary info, slider labels, status bar (**minimum size**) |
| `readout`  | 13 / 18     | 500     | Numeric values (tabular)                                     |

Rules: no text below **12 px**; body line length ≤ 70 characters in dialogs; sentence case in both languages (no all-caps); Font loading uses `font-display: swap` with a metric-matched fallback stack (`Inter, system-ui, "Segoe UI", Roboto, sans-serif`) to avoid layout shift.

### 3.5 Space, size, shape, elevation

| Group        | Tokens                                                                                                                                                                              |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Spacing      | 4-px base: `0, 2, 4, 6, 8, 12, 16, 20, 24, 32, 40, 48`                                                                                                                              |
| Control size | `sm` 28 · `md` 32 (default desktop) · `lg` 40 · `touch` 44 (mobile default; primary controls 48)                                                                                    |
| Radius       | `sm` 6 (chips, inputs) · `md` 8 (buttons, thumbnails, cards) · `lg` 12 (popovers, dialogs) · `xl` 16 (sheets) · `full` (pills, dots)                                                |
| Borders      | 1 px `--border` for layout; 1 px `--border-strong` for controls                                                                                                                     |
| Elevation    | Flat by default. `e1` popover/menu: `0 4px 16px rgb(0 0 0 / .28)` dark, `/ .12` light. `e2` dialog: `0 12px 32px rgb(0 0 0 / .4)` dark, `/ .18` light. No blur, no backdrop filter. |
| Layers (z)   | canvas 0 · panels 10 · filmstrip 20 · toolbar overlays 30 · popovers 50 · dialogs 60 · toasts 70                                                                                    |

### 3.6 Focus and selection

- **Focus indicator (all focusable elements):** two-tone ring `box-shadow: 0 0 0 2px var(--focus-inner), 0 0 0 4px var(--focus-outer)`. The outer ring contrasts with the surrounding surface and the inner ring with the element, so focus is visible on any thumbnail or panel. Never removed; `:focus-visible` only.
- **Selection:** 2 px accent ring (photos) or `--accent-soft` fill (rows). Focus and selection therefore look different and can coexist.
- **Hover:** `--surface-3` fill; never accent.

### 3.7 Motion

| Token        | Value                       | Use                         |
| ------------ | --------------------------- | --------------------------- |
| `--dur-fast` | 100 ms                      | Hover, press                |
| `--dur-base` | 160 ms                      | Menus, chevrons, tabs       |
| `--dur-slow` | 240 ms                      | Dialogs, sheets, page enter |
| `--ease`     | `cubic-bezier(.2, 0, 0, 1)` | All transitions             |

Page enter = 240 ms opacity fade with a 8 px rise and scale 0.97 → 1 (image "settles in"); where the browser has View Transitions and the next screen's code is already loaded, a screen change (Welcome → Library → Develop, and Back) is one transition: the page slides 16 px with a fade and the opened thumbnail grows into the Develop photo, while the navbar and the two side panels are named (`navbar`, `left-panel`, `right-panel`) so they stay put and cross-fade instead of sliding; otherwise it swaps at once and the code is fetched. A shell that mounts inside a transition never plays its own enter animation (it would restart from blank when the transition ends). Panel blocks rise in one after another (`stagger-in`). Tab and tool content rises DOWN into place (`translateY(-6px)` to 0, never toward the bottom: that would add scrollable overflow and flash a scrollbar). Changing the Develop left-panel tab or the right-panel tool fades the new content in. Press feedback: every `Button`, toggle, tab, select trigger, checkbox, grid cell, filmstrip cell, history row and rating star scales to 0.97 while pressed (stars pop to 1.25). Side panels slide 12 px in from their edge when toggled on. Mobile Develop is space-first (tier-1 buttons are 36 px squares while open; a highlight slides between tier-1 and tier-2 tools; the sheet and its keyframe read one `--sheet-h`, so the grow animation can never end at a different height than the resting one; inside the sheet `.mobile-dense` shrinks the coarse-pointer controls to 28 px slider rows, 36 px inputs and 32 px chips with 12 px text — every chip, whether it switches a section or acts, e.g. Heal · Clone or Grading · B&W, marked `rona-chip`): with a panel open the bottom bar drops its names (icons only; `title` and `aria-label` keep them), the tool row is 40 px and the sheet `clamp(9rem, 22vh, 14rem)`; the histogram is a 96 × 40 px canvas on a translucent black plate (`bg-black/45`) at the top-left of the photo, below the navbar, non-interactive and `aria-hidden` (the Info dialog has the full histogram with its text summary and the switch, persisted as `ui.mobileHistogram`). Loading: nothing that waits on a chunk renders blank: panels show `PanelFallback` skeleton rows and modals a spinner over a dimmed backdrop, both fading in only after 150 ms so a fast load never flashes; skeletons use `--skeleton-base/--skeleton-hi`. Quick actions (rating, flag, label, undo/redo, apply preset, copy/paste edit) are confirmed by the **action HUD**, a pill that rises above the bottom for about a second and replaces itself, never stacks, and is announced to screen readers. List changes in the Library grid (sort, filter, remove, Undo) glide moved cells (FLIP), fade in cells that appear where another was and fade out removed photos from where they were; scrolling, resizing, bulk changes (more than 60 cells) and reduced motion never animate. Photo change = 120 ms cross-fade. Only `opacity` and `transform` animate. Under reduced motion all durations become ~0 and View Transitions are skipped (REQ-DSN-004). Reduced motion is the OS `prefers-reduced-motion` setting **or** Settings ▸ Appearance ▸ **Reduce motion** (a switch, off by default, saved with the preferences and mirrored on `<html data-reduce-motion>` before first paint); the switch adds to the OS preference and can never turn it off (WCAG 2.3.3). JS-driven motion (WAAPI, `scrollIntoView`, View Transitions, tweens) asks `prefersReducedMotion()` (`shared/helpers/motion.helpers.ts`). Every keyframe and transition reads these tokens (no literal durations or easings; the 520 ms hero rise and the looping shimmer/meter are the only exceptions). A closing Base UI popup (dialog, overlay, popover, select, tooltip) animates out in `--dur-fast`: the `[data-ending-style]` rule next to each `animate-*-in` class. Programmatic scrolling (`scrollIntoView`, `scrollBy`) uses `scrollBehavior()` (`shared/helpers/motion.helpers.ts`), which is instant under reduced motion because CSS cannot reach those options.

### 3.8 Iconography

Line icons, 1.5–1.75 px stroke, round caps, 16/20/24 px, `currentColor`. Library: `lucide-react` (already present) with custom icons only where a photo-specific glyph is missing (radial mask, brush, clone). Icon-only buttons always have an accessible name and a tooltip (`IconTooltip`, same text as the aria-label; never the native `title`); essential meaning is never icon-only on first use.

### 3.9 Control sizing

There is one size set (the former normal/compact density modes were removed); only the input type changes it.

| Input                                          | Root size | Body | Control `md` | List row | Tap / hit target |
| ---------------------------------------------- | --------- | ---- | ------------ | -------- | ---------------- |
| Mouse / trackpad (`pointer: fine`)             | 16 px     | 14   | 32           | 36       | ≥ 24 px          |
| Touch — phones and tablets (`pointer: coarse`) | 16 px     | 14   | 44           | 44       | ≥ 44 px          |

On touch, the shared primitives (button, toggle, tabs, select, switch, number field, menu items, slider hit area and reset) grow to the 44 px row via `pointer-coarse:` variants, so every screen gets thumb-sized targets without per-screen overrides.

### 3.10 Token implementation (reference)

```css
/* tokens.css — light is the :root default; dark is opt-in via data-theme (set pre-paint) */
:root {
  color-scheme: light;
  --bg: #f3f3f3;
  --surface-1: #fafafa;
  --surface-2: #ffffff;
  --surface-3: #ededed;
  --canvas: #e6e6e6;
  --border: #dadada;
  --border-strong: #8c8c8c;
  --fg: #1d1d1d;
  --fg-muted: #5a5a5a;
  --fg-subtle: #6b6b6b;
  --accent: #1d63e0;
  --accent-fg: #ffffff;
  --accent-soft: color-mix(in oklab, var(--accent) 14%, var(--surface-1));
  --success: #1b7a4b;
  --warning: #8a5a00;
  --danger: #c2302a;
  --focus-outer: #111111;
  --focus-inner: #ffffff;
  --label-red: #d3302a;
  --label-yellow: #a87800;
  --label-green: #1b7a4b;
  --label-blue: #1d63e0;
  --label-purple: #7a3fd0;
  --radius-sm: 6px;
  --radius-md: 8px;
  --radius-lg: 12px;
  --radius-xl: 16px;
  --dur-fast: 100ms;
  --dur-base: 160ms;
  --dur-slow: 240ms;
  --ease: cubic-bezier(0.2, 0, 0, 1);
}
:root[data-theme="dark"] {
  color-scheme: dark;
  --bg: #1c1c1c;
  --surface-1: #232323;
  --surface-2: #2c2c2c;
  --surface-3: #363636;
  --canvas: #141414;
  --border: #3b3b3b;
  --border-strong: #7a7a7a;
  --fg: #ededed;
  --fg-muted: #a8a8a8;
  --fg-subtle: #939393;
  --accent: #6ea8ff;
  --accent-fg: #0a1830;
  --accent-soft: color-mix(in oklab, var(--accent) 20%, var(--surface-1));
  --success: #4cc38a;
  --warning: #e5b04a;
  --danger: #ff7a72;
  --focus-outer: #ffffff;
  --focus-inner: #0b0b0b;
  --label-red: #ff6b63;
  --label-yellow: #f2c94c;
  --label-green: #4cc38a;
  --label-blue: #6ea8ff;
  --label-purple: #b48cff;
}
@media (prefers-reduced-motion: reduce) {
  :root {
    --dur-fast: 0.01ms;
    --dur-base: 0.01ms;
    --dur-slow: 0.01ms;
  }
}
```

```css
/* Tailwind 4 mapping */
@theme inline {
  --color-background: var(--bg);
  --color-surface: var(--surface-1);
  --color-surface-raised: var(--surface-2);
  --color-surface-hover: var(--surface-3);
  --color-canvas: var(--canvas);
  --color-border: var(--border);
  --color-border-strong: var(--border-strong);
  --color-foreground: var(--fg);
  --color-muted: var(--fg-muted);
  --color-subtle: var(--fg-subtle);
  --color-accent: var(--accent);
  --color-accent-foreground: var(--accent-fg);
  --color-accent-soft: var(--accent-soft);
  --color-success: var(--success);
  --color-warning: var(--warning);
  --color-danger: var(--danger);
  --radius-sm: var(--radius-sm);
  --radius-md: var(--radius-md);
  --radius-lg: var(--radius-lg);
  --font-sans: "Inter Variable", Inter, system-ui, "Segoe UI", Roboto, sans-serif;
}
```

The pre-paint script and `normalizeTheme()` keep resolving the same theme (SRS-CON-016). First-run theme follows the operating-system preference; after that, the user's explicit choice wins. There is no third "System" option (v1.x decision retained).

## 4. Component specification

Every component has: **anatomy**, **states** (default, hover, focus-visible, active, disabled, loading, error where relevant), **keyboard**, **ARIA**, **i18n rules**, and its reference in the suite design system's Storybook (SRS-UIK-005). "Source" follows the ownership matrix (REQ-UIK-002, SRS Appendix A); the availability of each Base UI part is verified in P0.

### 4.1 Ownership matrix

| Component                    | Source in v2                                                                            | Notes                                                                                                                     |
| ---------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Button, IconButton, Badge    | shadcn (`shared/components/ui`), native `<button>`                                      | Variants: primary, secondary, ghost, destructive; sizes sm/md/lg/touch                                                    |
| Input, Textarea, Label       | shadcn + native `<input>`, `<textarea>`, `<label>`                                      | Error text tied with `aria-describedby`                                                                                   |
| NumberField                  | Custom on native input                                                                  | Accepts `.` and `,`; unit suffix; used with sliders                                                                       |
| Checkbox, Switch             | Base UI                                                                                 | `checked` strictly boolean; explicit indeterminate                                                                        |
| Select                       | Base UI                                                                                 | Long lists (keywords) virtualised                                                                                         |
| Tabs, ToggleGroup, Segmented | Base UI                                                                                 | Segmented = Library / Develop, combine modes, tool choice                                                                 |
| Accordion (panel section)    | Base UI                                                                                 | Header = button with `aria-expanded`; reset control is a separate button                                                  |
| Dialog, Sheet                | Base UI Dialog (native `<dialog>` evaluated)                                            | Focus trap, focus return, Esc; Sheet = mobile bottom/side variant                                                         |
| Popover, Tooltip             | Base UI                                                                                 | Tooltips supplementary only (WCAG 1.4.13: hoverable, dismissible, persistent)                                             |
| Confirm / prompt dialog      | Base UI Dialog (`confirmDialog`, `promptDialog`)                                        | Every confirmation and name prompt; never `window.confirm`/`prompt`/`alert`                                               |
| Menu, ContextMenu            | Base UI                                                                                 | Long-press has a visible alternative                                                                                      |
| ScrollArea                   | Native overflow + styled scrollbar                                                      | Cheaper on low-end devices                                                                                                |
| Separator                    | Native `<hr>` / `role="separator"`                                                      | —                                                                                                                         |
| Toast                        | Custom; two always-mounted live regions (`status` polite, `alert` assertive for errors) | Never steals focus; pauses its countdown on hover/focus; an identical toast is shown once; dismiss ≥ 24 px (44 px coarse) |
| Progress                     | Custom on `role="progressbar"`                                                          | Determinate and indeterminate                                                                                             |
| Skeleton, EmptyState, Kbd    | Custom                                                                                  | —                                                                                                                         |
| **AdjustmentSlider**         | **Custom** (may wrap Base UI Slider for simple ones)                                    | §4.2                                                                                                                      |
| ColorWheel, Curve            | Custom                                                                                  | Numeric equivalents required                                                                                              |

**Curve (ADR-0052, design guide GraphEditor "Kurva nada RONA").** The Light panel's action row is `[Auto] … [Curve] [Reset]`: Auto at the start, Curve just left of the panel reset. Curve is a toggle (`aria-pressed`, `aria-expanded`; a 6 px dot after its label while the curve is not straight) that opens the editor inline above Exposure on desktop, scrolling it into view. On the phone Curve is a mode instead: the sheet, tool row and bottom bar give way to the Curve bar (48 px row: title, reset icon, `tonal` Done; 56 px row: five 44 px round buttons, a 24 px ring in the channel colour filled with a 10 px dot when chosen, Parametric the `chart-spline` icon), and the graph is drawn over the photo in white with the gizmo shadow, square and as large as the space between the top bar and the Curve bar allows. Chips RGB · Red · Green · Blue · Parametric (choosing one keeps the panel's scroll) and an icon reset for the shown mode sit in one row. The graph is square, up to 256 px (224 px on a coarse pointer), with a 25/50/75 % grid, a dashed diagonal, the active curve 2 px (RGB in `fg`, channels in `label-red/green/blue`) and the other bent channels as faint ghosts. Press the graph to add a point and drag it; drag a point to move it (it stays inside the graph and between its neighbours); press a point twice or Delete to remove it; arrows move 1 % (Shift 5 %); at most 16 points; the line under the graph reads "Input 128 · Output 140" for the chosen point, else a one-line hint. Parametric shows the curve with the three split lines; dragging up or down in a region changes it (each region is also a keyboard slider; the readout names the region dragged or focused, "Lights +20"), and the three splits are one track with three handles below the graph, at least 5 % apart. No slider rows. One gesture or key press is one undo step.
| Histogram | Custom canvas | Text summary + keyboard zones |
| Crop overlay, mask gizmos | Custom | Focusable handles + numeric fields |
| Rating, LabelDot, FlagIcon | Custom | Announce as text |
| Grid, Filmstrip | Custom on the in-repo virtualisation core | Grid semantics + roving focus |

### 4.2 AdjustmentSlider (the most-used control)

```
 Exposure                               +0.35      ← label (caption, muted) · value (readout, fg, tabular)
 ─────────────●───────┃──────────────────           ← track 2 px (--border-strong) · fill 3 px (--accent) from the centre
                       ↑ zero mark                     thumb 14 px (fg) · hit area ≥ 24 px (44 px on touch)
```

| Aspect       | Specification                                                                                                                                                              |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Layout       | Label and value on one line, track below; width fills the panel; long labels (Indonesian) wrap or ellipsize with full text available to assistive tech                     |
| Fill         | Bipolar sliders fill from the zero mark; unipolar fill from the left. Temp/Tint show their gradient tracks; the thumb stays neutral                                        |
| Modified cue | A small accent dot in the section header when any slider in it differs from default; a per-slider reset button appears on hover/focus **and** whenever the value ≠ default |
| Interaction  | Drag = live update, one commit on release; double-click the value opens numeric entry; arrow keys, Shift ×10, PageUp/Down, Home/End; Esc cancels a drag (SRS-CTL-001…008)  |
| Touch        | Track hit area 44 px; thumb 20 px; long labels wrap; value tap opens numeric entry                                                                                         |
| Announcement | Debounced polite live region: "Exposure, plus 0.5 EV" (localised)                                                                                                          |
| Performance  | Only the changed slider and the canvas update; store selectors are per-parameter (REQ-PRF-003)                                                                             |

### 4.3 Other domain components

| Component      | Behaviour and look                                                                                                                                            |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tool rail      | Vertical, 48 px: Edit, Crop, Masking, Presets. Active = `--accent-soft` plate. Roving tabindex, `aria-pressed`. Each has a tooltip with its shortcut          |
| Panel section  | Header 40 px: chevron + label + modified dot + reset. Only **Light** is open by default. State persisted per user                                             |
| Histogram      | 84 px tall, RGB + luma at low opacity; clipping indicators; zones focusable for arrow-key adjustment; a visually hidden text summary                          |
| Grid item      | 3:2 cell, radius 8; overlays appear on hover/focus/selection (rating, flag, label dot); selected = 2 px accent ring; focus = two-tone ring; caption on demand |
| Filmstrip item | 3:2 thumbnail; active = accent ring; keeps active item scrolled into view; collapsible                                                                        |
| History item   | 32 px row; current = `--accent-soft`; click to jump; hover preview thumbnail                                                                                  |
| Preset tile    | Preview on current photo, fixed-ratio box, name below; apply / partial-apply actions                                                                          |
| Zoom bar       | Pill over the canvas: Fit · zoom % · Before/After; every action also available from menu and keyboard                                                         |
| Status bar     | 24 px: save state (dot + text), selection count, light-meter readout (`ƒ/2.8 · 1/250s · ISO 100 · 85mm`, tabular, locale-invariant)                           |

### 4.4 Definition of done (per component)

- [ ] Uses tokens only (no literals); both themes reviewed; both locales fit (pseudo-locale +40%).
- [ ] All states designed; focus ring visible on `--surface-1/2/3` and on photos.
- [ ] Keyboard behaviour matches the WAI-ARIA pattern; no keyboard trap; focus returns correctly.
- [ ] Accessible name, role, value; localised strings; live announcement where values change.
- [ ] Pointer target ≥ 24×24 CSS px (44 px on touch layouts); drag has a non-drag alternative.
- [ ] Matches the design system's Storybook + axe check + screenshot baseline (theme × locale × breakpoint).
- [ ] No `asChild`; composition via `render` or wrappers; no Radix/TanStack imports.

## 5. Layout and screens

### 5.1 App shell

| Region       | Desktop ≥ 1280                                                                                        | Tablet 768–1279           | Mobile < 768                         |
| ------------ | ----------------------------------------------------------------------------------------------------- | ------------------------- | ------------------------------------ |
| Top bar      | 48 px, full                                                                                           | Phone layout              | 56 px; Develop: back + icons only    |
| Left panel   | 240 px (Navigator, then Info/History/Sets/Snapshots tabs in Develop; Collections/Keywords in Library) | Collapsible drawer 280 px | Overlay drawer                       |
| Right side   | Tool rail 48 px + Edit panel 280 px (floats over the canvas at 1024–1079 px)                          | Collapsible drawer        | Bottom sheet + bottom tool bar 72 px |
| Filmstrip    | 88 px, collapsible                                                                                    | 96 px                     | 80 px (or hidden while editing)      |
| Status bar   | 24 px                                                                                                 | Abbreviated               | Hidden (toasts only)                 |
| Grid columns | Auto, cell min 160 px (S 120 / L 220)                                                                 | Auto, min 150 px          | 3 columns (S) / 2 (L)                |

Top bar contents, in order: **mark + project name menu** · **Library | Develop** segmented control (centre) · **undo, redo, before/after (Develop), help, settings** · **Import Photos** (Library, desktop; outline) · **Export** (the single primary action). Help sits immediately before Settings in the same row on every screen (WCAG 3.2.6: same relative order).

### 5.2 Information architecture of the Edit panel (progressive disclosure)

The v1.3.0 panel list (Light, Color, Color Grading, Effects, Detail, Optics, Geometry) is simplified — **REQ-DSN-007**:

| Section     | Contents                                                                                                                        | Default |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------- | ------- |
| **Light**   | Exposure, Contrast, Highlights, Shadows, Whites, Blacks, Auto and the tone **Curve** (§4.1)                                     | Open    |
| **Color**   | Temp, Tint, Vibrance, Saturation; sub-groups **Color Mix** (HSL), **Grading** (Shadows · Midtones · Highlights · Global wheels) | Closed  |
| **Effects** | Clarity, Dehaze, Vignette, Grain                                                                                                | Closed  |
| **Detail**  | Sharpening, Noise reduction                                                                                                     | Closed  |
| **Optics**  | Distortion, CA, Defringe, Vignetting                                                                                            | Closed  |
| **Healing** | Heal · Clone · Red Eye, brush size/feather, spot list                                                                           | Closed  |
| **Profile** | Camera profile list (RAW PV2) with a hover preview of the photo in each, Amount                                                 | Closed  |

The order mirrors mobile's Edit tool row. Crop (with **Geometry** as a collapsible section; Guided keeps the Crop panel open), Masking (each mask's sliders behind Light · Color · Effects · Shape chips, like mobile) and Presets (with a **LUT** section under the list) live in the **tool rail** (a centered row in the right panel, between the histogram and the edit sections); a tool panel has no Back button (the rail's Edit returns) and Crop's reset sits in its header; Info (default), History, Sets and Snapshots live in the **left panel tabs**. Nothing is removed; features are regrouped so the first screen is calm. Sub-groups are collapsed until opened.

### 5.3 Screens

| Screen               | Layout and behaviour                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Welcome**          | Centred mark + wordmark, one-line promise, **New project** (primary) and **Open folder** (secondary; shown only where the browser has the File System Access API), recent projects list, **Dropping photos or folders on the page** (mouse devices only) shows a full-window overlay and starts a new "My Photos" project with them; "Your photos never leave this device." Privacy line is a real sentence, not a badge.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Library**          | Sidebar (Collections, Smart, Keywords), toolbar (filter chips, search, sort, size slider), grid, right Info panel (rating, label, title, keywords, EXIF readout). Compare/Survey opens as a mode of the grid.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **Develop**          | Left tabs, canvas with zoom pill, tool rail + Edit panel, filmstrip, status bar. Before/After with `\`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **Import**           | Dialog: drop zone + "Choose files / Choose folder", options (subfolders, previews, skip duplicates, read XMP), progress with counts and a summary.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Export**           | Dialog: header with the photo count and a **Preset** dropdown (saved presets, "Save current settings as preset…"); labelled sections, each with a one-line hint: **File** (format toggle JPEG/PNG/TIFF, quality, bit depth, colour space), **Size** (resize mode, value, "Output ≈ W × H px"), **Output sharpening** (always opens at None; a preset may set it), **Metadata** (copyright always included, shown locked; Camera info and Location (GPS) switches, independent), **Watermark** (switch; when on, a row with the current text or logo and position, and **Edit** opening the watermark view), **Save to** (toggle per device: Folder · Next to original · Downloads · Share, folder chip with Choose/Change), **File name** (template with tap-to-insert tokens and a preview). Two columns from md, one column below. A sticky footer holds the live summary, the progress hint, Cancel and Export. The **watermark view** replaces the body inside the same dialog: Back (focused on open; focus returns to Edit), a live preview on the first photo drawn with the export's own watermark code, a 3×3 grid of dots over the preview (radio group, arrow keys) that sets the position, then Text/Logo, opacity and size. No resolution field: each file keeps its source PPI (240 when the file has none). Remembers last settings. |
| **Sync**             | Dialog with a panel checklist (crop, retouch, geometry off by default) and target count. Afterwards a toast offers Undo, and each target thumbnail shows a status badge (waiting, applying, synced, failed).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **Enhancement**      | Dialog: choose Denoise or Super-resolution, Duplicate or Replace, estimated effort note on slow devices; progress with Cancel.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **Settings**         | **Dialog** (owner-confirmed): left nav (**About**, Appearance, Shortcuts, Performance, Storage, **MCP**, **Changelog**) + content, opening on About; full-height sheet on mobile. **Language**, theme, accent and Reduce motion in Appearance; the app, version, project, storage mode and photo count in About; Changelog renders CHANGELOG.md as a virtualised timeline (variable-height rows, newest first). **Shortcuts** lists every key and holds the single-key shortcuts switch (WCAG 2.1.4); the same panel is the Keyboard Shortcuts dialog (Help menu). **MCP** (desktop only) lets an AI agent that supports MCP control RONA: the switch "Allow AI agents to control RONA", Status, Port, then "Connect an AI agent" with a hint, three numbered steps, a copyable config block (`npx -y <origin>/mcp`) and an accordion with one closed section per config format (Claude Code, Claude Desktop, Cursor, Windsurf and Gemini CLI share `mcpServers`; VS Code; Codex CLI), each with where to put the config per agent and its own copy button.                                                                                                                                                                                                                                                                                         |
| **Update / offline** | While a project is open: a persistent toast "A new version of RONA is available" with _Update now_, plus the non-blocking banner as the fallback. With no project open the update applies at once; after any update reload a toast confirms "RONA updated to vX". First install: "Ready to work offline". Losing / regaining the connection: a short toast; offline is still a normal state (no banner). Toasts sit bottom-right on desktop and top-centre under the navbar on phones/tablets, so they never cover the bottom tool bar.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

### 5.4 States (every screen)

Empty (a filtered-out grid offers _Reset filters_) · loading (skeleton, never spinner-only for lists) · partial (progressive thumbnails) · error (plain language + one action; a failed background job stays in the activity panel as an alert until dismissed, a Develop photo that cannot be decoded offers _Retry_) · offline · read-only (banner explaining why) · permission needed · GPU-degraded (small notice in Settings ▸ Performance and status bar).

## 6. Accessibility design (WCAG 2.2 AA)

### 6.1 Rules baked into the design

| Topic              | Design rule                                                                                                                                                                                  | WCAG                  |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| Contrast           | Values in §3.3; re-verified on token change                                                                                                                                                  | 1.4.3, 1.4.11         |
| Colour not alone   | State = icon/shape + text (saved indicator has dot + word; labels have names; errors have icon + message)                                                                                    | 1.4.1                 |
| Focus              | Two-tone ring on every focusable element (§3.6); never removed                                                                                                                               | 2.4.7                 |
| Focus not obscured | Filmstrip, sheets and toasts never cover the focused control; use `scroll-padding` equal to sticky heights; toasts appear top-right away from the grid                                       | 2.4.11                |
| Target size        | Desktop `md` controls 32 px, dense icon buttons ≥ 28; nothing below 24 px; touch 44 px                                                                                                       | 2.5.8                 |
| Dragging           | Every drag has a keyboard or single-pointer alternative (User Journey §6)                                                                                                                    | 2.5.7                 |
| Keyboard           | Logical order: top bar → left panel → canvas → tool rail/Edit panel → filmstrip → status; skip-link at the start; single-key shortcuts can be disabled                                       | 2.1.1, 2.1.4, 2.4.3   |
| Consistent help    | "?" menu (Shortcuts, Copy diagnostics, About) at the same place in the top bar, desktop layout only; on a phone About (with Copy diagnostics and Suite workflow) is in Settings (2026-12-14) | 3.2.6                 |
| Redundant entry    | Export/metadata/sync settings persist and pre-fill                                                                                                                                           | 3.3.7                 |
| Reflow and zoom    | Panels reflow to a single column at 320 px; the canvas is exempt (two-dimensional content)                                                                                                   | 1.4.4, 1.4.10, 1.4.12 |
| Motion             | Reduced motion honoured in CSS and JS                                                                                                                                                        | user need             |
| Language           | `<html lang>` follows the UI locale                                                                                                                                                          | 3.1.1                 |

### 6.2 Landmarks and names

On a screen change (Welcome → Library → Develop) the tab title becomes "<main landmark name> — RONA", the screen name is announced politely, and focus moves to `main` unless something already holds it (a dialog opening at the same time); if the screen swaps its `main` while opening (Develop: the "no photo" gate, then the viewer), focus follows the replacement for 3 s.

`banner` (top bar) · `navigation` (left panel/sidebar) · `main` (canvas or grid) · `complementary` (Edit/Info panel) · `region` labelled "Filmstrip". The canvas exposes an accessible name and a description of the current edit state; thumbnails expose file name, rating, flag and label as text.

### 6.3 Keyboard map (interaction contract)

| Where     | Keys                                                                                                                     |
| --------- | ------------------------------------------------------------------------------------------------------------------------ |
| Grid      | Arrows move by cell; PageUp/PageDown by viewport; Home/End; Enter opens; Space toggles selection; Ctrl/Cmd+A selects all |
| Slider    | ←/↓ and →/↑ step; Shift ×10; PageUp/PageDown ×10; Home/End min/max; Enter commits typed value; Esc cancels               |
| Tool rail | Arrows move; Enter/Space activates; shortcut letters (R crop, Q spot, K brush, M gradient) unless disabled               |
| Dialogs   | Tab cycles inside; Esc closes; focus returns to the trigger                                                              |
| Global    | `G` grid · `D` develop · `\` before/after · `Cmd/Ctrl+Z` undo · `Cmd/Ctrl+Shift+E` quick export (v1.3.0 map preserved)   |

## 7. Responsive and touch behaviour

Gestures follow v1.3.0 (pinch, pan, double-tap, swipe, long-press, edge-swipe) and **each has a visible alternative** (buttons, menus). On mobile the tool sheet opens to a half height showing ~5 sliders, drags to full height, and never covers the filmstrip's active item. Safe-area insets are respected.

The desktop layout needs at least 1024 px of width AND a fine primary pointer; phones and touch tablets in any orientation get the phone layout (ADR-0042 as amended). Between 1024 and 1079 px the right panel floats over the canvas (from 1080 px both side panels sit beside it); the pointer also drives hover effects and the drag hint. The shortcut legend under the work area shows in the desktop layout only (`md`), so the phone layout hides it, a narrow desktop window included (design guide ShortcutHelp, 2026-12-13). In Develop on the phone layout the top bar is a solid 56 px bar: Back, then Undo, Redo, Info, Help, Settings and Export as 44 px icons that never overlap; the logo and project name are hidden there (the project menu is in Library). The phone layout has no separate Close project button, in Library or Develop: the project menu holds it (design guide TopBar, 2026-12-13). The tool panel is a docked sheet above the bottom bar whose height follows its content up to 40dvh (35dvh when the screen is under 760 px tall; design guide Dialog, "Sheet alat HP"), its content at most 576 px wide on a tablet; the photo is fitted in the space above it; slider rows keep a fixed 24 px label line and let the touch targets overlap it (value 36 px, reset 40 px, track 32 px), so a row is ~52 px. Its bottom tool bar is **Edit · Masks · Presets · Crop**, one centred group with a sliding highlight (the 14 November look, design guide ActionBar, 2026-12-14): icon over name while no panel is open; with a panel open the names fade and the buttons shrink to 36 px icon squares (names stay as accessible names). The tool sheet has no head: Undo, Redo and Info are in the top bar, the sheet closes when its tab is tapped again or on Escape; there is no grid of tool tiles and no "All tools": the Edit tool row is the one way to pick a tool (2026-12-14). Edit opens a scrollable tool row just above the bar — Light, Color, Effects, Detail, Optics, Healing, Profile — with Light selected; Profile shows the camera profiles as a filmstrip of the photo rendered with each profile at full Amount (tap to apply, ringed while applied, Amount slider under the strip; non-PV2-RAW photos get a one-line note instead); LUTs live under Presets ▸ LUT as a filmstrip of the photo rendered with each imported LUT (None first, an Import tile last, tap to apply, long-press to remove, Intensity under the strip while one is applied; the list is saved per project); Color holds **Grading** and **Color Mix** as sub-views opened from chips above its B&W / Auto WB row (Lightroom-style): Grading shows Shadows · Midtones · Highlights · Global chips with Done, one large colour wheel for the chosen zone (Global moves all three at once) and its Hue / Saturation / Luminance plus Blending / Balance sliders; Color Mix shows Hue · Saturation · Luminance chips with reset and Done over the eight colour sliders; each tool shows its sliders directly (no drill-down). The sheet has no header (see the bottom bar above); tapping the active Edit tool hides its sliders (the tool row stays) and tapping it again brings them back; tapping the active bottom-bar tab closes the panel. Every panel keeps its reset (and, for LUT, the Import button) on the same row as its chips; Color's row is Grading · Color Mix, a divider, then B&W (fills when on) and Auto WB as matching pills; Healing's Heal · Clone · Red Eye are chips too. Mobile panels carry no instruction captions: each tool explains itself. Healing opens with Heal armed (Heal · Clone · Red Eye chips, Size and Feather — Red Eye hides Feather), a one-time pill on the photo says what to tap until the first spot is placed, and placed spots show as a count with Undo last and Clear all. Detail has an AI chip (Denoise or Super-Resolution as two cards, the chosen card's one option, Save as New copy (default) or Replace original, and a button that names the result; RAW only — any other photo gets a short explanation instead of controls; progress shows in the top bar). Crop keeps Constrain to image, Enable crop and the reset icon on one row. Geometry is Lightroom-style: Off · Auto · Level · Guided chips with the reset beside them (Auto and Level spin while analysing), then Vertical, Horizontal, Rotate, Aspect, Scale, X/Y Offset; Guided hides the panel so the whole photo can be drawn on, with Reset · Apply · Done above the bottom bar, and Done returns to Geometry. Switching chips scrolls the panel back to the top. Stacked sections become a row of chips instead of a long scroll: Effects (Effects · Vignette · Grain), Detail (Sharpening · Noise Reduction), Optics (Lens · Defringe), Crop · Geometry, Presets · History, and the selected mask's options (Light · Color · Effects · Shape). Presets shows a Lightroom-style gallery: folder chips (All + each folder) over a strip of 84 px tiles, each the current photo rendered with that preset; tap applies it (one undoable step, the applied tile is ringed), long-press a user preset to delete it. Tiles render one at a time from a 320 px downscaled source, are cached per photo and edit state, and refresh 400 ms after editing stops. On touch, a slider only starts dragging once the finger moves sideways, so vertical swipes scroll the panel; the drag then moves relative to where the finger started (no jump) and the panel stops scrolling until release; a still tap jumps to the tapped value. With a mouse, a focused slider (clicked or tabbed to) also follows the scroll wheel (Shift = ×10). Each slider row reads label · reset · value. Horizontally scrolling rows (chips, the Settings tabs) fade 24 px at an edge that still hides content (the Edit tool row does not: 40 px tools, no fade, as before the UI polish pass; design guide Tabs, 2026-12-13), and the chosen item is scrolled into view. Modal dialogs open as bottom sheets on the phone layout (handle, rounded top corners, safe-area padding, title left, actions in one row right-aligned); Settings stays a centred dialog with a fixed height and its own scrolling pane (DD-06). The Library strip starts with an Open catalog button (the edge swipe still works) and Escape closes the drawer. The mobile Library bar has an Import icon next to Export, and its sort control is a borderless ghost select that fits the 48 px strip. Because there is no status bar on mobile, the top bar shows the save state (Saving… / Saved / Save failed) and any running operation in a fixed-width slot before the icons, so a state change never moves them (icon only below 480 px). Installed to the iOS home screen, the app draws under the translucent status bar, so the top bar on every screen (and the Welcome page, the catalog drawer header) starts below `env(safe-area-inset-top)` with 8 px of extra room (a 56 px bar on phones and tablets) and stays tappable; in standalone mode the app is sized to `100vh`, because iOS reports `100%`/`dvh` short by the status bar and would leave an empty strip at the bottom. Installed on desktop, the top bar doubles as the window's title bar (Window Controls Overlay): it keeps clear of the OS window buttons and the window can be dragged by it.

## 8. Internationalisation design

### 8.1 Voice and tone

| Aspect  | English                               | Indonesian (casual)                                                           |
| ------- | ------------------------------------- | ----------------------------------------------------------------------------- |
| Address | "you"                                 | **"kamu"** (not "Anda")                                                       |
| Style   | Short, calm, active voice             | Short, warm, everyday words; no slang or abbreviations like "nggak" in the UI |
| Errors  | Say what happened and what to do next | Sama: apa yang terjadi + langkah berikutnya, tanpa menyalahkan pengguna       |
| Success | Brief and friendly                    | Singkat, boleh hangat ("Beres!" untuk selesai)                                |
| Terms   | Photo-editing terms as in the field   | Istilah yang sudah dipakai fotografer tetap (lihat glosarium)                 |

| Situation        | English                                                                              | Indonesian                                                                  |
| ---------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| Empty library    | "No photos yet. Drop photos here or choose a folder."                                | "Belum ada foto. Tarik foto ke sini atau pilih folder."                     |
| Import done      | "Done! 48 photos imported, 2 skipped."                                               | "Beres! 48 foto masuk, 2 dilewati."                                         |
| Cannot open file | "We couldn't open this file. It may be damaged or in a format we don't support yet." | "File ini tidak bisa dibuka. Mungkin rusak, atau formatnya belum didukung." |
| Privacy line     | "Your photos never leave this device."                                               | "Fotomu tetap di perangkatmu."                                              |
| Update ready     | "Update ready. It applies the next time you open a project."                         | "Update siap. Diterapkan saat kamu membuka proyek berikutnya."              |
| Model missing    | "AI model unavailable. Auto still works without it."                                 | "Model AI belum tersedia. Auto tetap bisa dipakai tanpanya."                |

### 8.2 Glossary (proposal — owner review required, A-16)

| English                                | Indonesian                           | Note                                         |
| -------------------------------------- | ------------------------------------ | -------------------------------------------- |
| Library / Develop                      | Pustaka / Edit                       | Shortcuts `G`/`D` are unchanged              |
| Exposure                               | Eksposur                             |                                              |
| Contrast                               | Kontras                              |                                              |
| Highlights / Shadows / Whites / Blacks | Highlight / Shadow / Whites / Blacks | Kept in English (common among photographers) |
| Temp / Tint                            | Suhu / Tint                          |                                              |
| Vibrance / Saturation                  | Vibrance / Saturasi                  |                                              |
| Clarity / Dehaze                       | Clarity / Dehaze                     | Kept                                         |
| Vignette / Grain                       | Vinyet / Grain                       |                                              |
| Sharpening / Noise reduction           | Ketajaman / Pengurangan noise        |                                              |
| Crop / Straighten                      | Potong / Luruskan                    |                                              |
| Heal / Clone                           | Perbaiki / Klon                      |                                              |
| Mask / Brush                           | Masker / Kuas                        |                                              |
| Preset / Snapshot                      | Preset / Snapshot                    | Kept                                         |
| History                                | Riwayat                              |                                              |
| Import / Export                        | Impor / Ekspor                       |                                              |
| Collection / Keyword                   | Koleksi / Kata kunci                 |                                              |
| Pick / Reject / Flag                   | Pilih / Tolak / Tandai               |                                              |

### 8.3 Layout rules for two languages

Design at +40% string length (pseudo-locale); never truncate essential text without an accessible full value; button labels may wrap on mobile but not clip; slider labels may wrap to two lines; numbers use `Intl` for counts and file sizes, while **photographic notation stays fixed** (`ƒ/2.8`, `1/250s`, `ISO 100`, `85mm`). Numeric fields accept `.` and `,`; coordinates require `.` (SRS-I18-009/010).

## 9. Design → code rollout (touch each component once)

Order follows the "touch once" rule (PRD §9.2): tokens and fonts → primitives (Button, Input, Switch, Checkbox) → overlays (Dialog, Popover, Menu, Tooltip) → domain controls (slider, wheel, histogram) → panels (Edit sections, Library sidebar) → screens. Each component is migrated with new kit + new visuals + extracted strings (en/id) + a11y + story in one pass.

| Old (v1.3.0)                                                | New                                                    |
| ----------------------------------------------------------- | ------------------------------------------------------ |
| Sodium amber accent, cyan focus                             | `--accent` blue (default); neutral two-tone focus ring |
| Space Grotesk + Inter + JetBrains Mono                      | Inter Variable only, tabular numerals                  |
| Radius 6 "machined"                                         | 6 / 8 / 12 / 16 soft scale                             |
| Aperture mark, iris/bloom motion                            | Lens-of-light mark; fade + 0.985 scale                 |
| Panels: Light, Color, Color Grading, …                      | Progressive IA (§5.2)                                  |
| Accent picker: blue, violet, emerald, rose (selection only) | Same ids, now drive `--accent`; default `blue`         |

Run the golden-image, axe and screenshot gates (`pnpm run ci` and the slower suites) locally before shipping the new look to production; there is no canary channel (PRD A-15).

## 10. Design quality gates

Screenshot baselines: 3 breakpoints × 2 themes × 2 locales × primary screens (SRS-NFR-025). axe on every screen and dialog state (SRS-NFR-024). Token-contrast check in CI (SRS-A11-004). Performance guardrails for UI: no `backdrop-filter`/blur, no animated shadows, no layout-shifting font swaps, images decoded async, long lists virtualised, the canvas drawn at half size (a draft, never below a 960 px long edge, skipped at 1280 px or less) while a control is dragged and at full size on release (`core/render/constants/draft-dimensions.constants.ts`), `content-visibility: auto` on off-screen panels where safe.

## 11. Decisions and open items

| ID    | Decision / question                                                                                                               | Status                                                                           |
| ----- | --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| DD-01 | Identity name **Calm Light**; accent **Rona Blue**; neutral chrome.                                                               | Accent SUPERSEDED by ADR-0035 (Ember default)                                    |
| DD-02 | New mark "lens of light" and stroke-drawn wordmark (`assets/brand`).                                                              | SUPERSEDED by ADR-0035 (frame and ember light) and ADR-0036 (lowercase wordmark) |
| DD-03 | Single font family (Inter) with tabular numerals; drop Space Grotesk and JetBrains Mono.                                          | Proposed                                                                         |
| DD-04 | Merge Color Grading and Color Mix into **Color**; regroup tools into a rail (REQ-DSN-007).                                        | Proposed                                                                         |
| DD-05 | Two-tone neutral focus ring instead of a coloured ring.                                                                           | Proposed                                                                         |
| DD-06 | Settings stays a **dialog** (owner-confirmed).                                                                                    | Decided                                                                          |
| DD-07 | Balanced dark/light; first-run theme follows the OS; no "System" option.                                                          | Decided                                                                          |
| Q-15  | **Photo background option** (Auto / black / neutral grey / white) in Appearance? Useful for judging colour; not requested yet.    | Open (Could)                                                                     |
| Q-16  | Indonesian glossary and tone review (A-16).                                                                                       | Open                                                                             |
| Q-17  | Are the concept renders and the mark in the right direction? Adjust before P2 starts (design is frozen at the start of P2, R-14). | Open                                                                             |

**DD-08 — Activity card (2.7.0, decided).** A long job (import, rebuilding previews, preparing photos for editing) is shown as one card per job on every screen size, not as a single status-bar line: bottom-right above the status bar on desktop, full width above the bottom edge on a phone. It follows the panel tokens (`bg-panel`, hairline border, no blur) and holds the job's label, a progress bar with a percentage, a step checklist (done in the success colour, running with a spinner, waiting muted), one detail line saying what is happening now or why a step exists, a details toggle and a cancel. Only the stage name is announced to screen readers (polite live region), the spinner does not turn under reduced motion, and the card can be collapsed to its title and progress bar. English and Indonesian copy: `import.import-dialog.*` and `shell.activity.*` (ADR-0028).

**DD-09 — Feedback pass (unreleased, decided).** Findings of the 2026-10-21 audit, fixed where they were real: failed jobs are visible (activity panel alert + dismiss) instead of vanishing; `Button` has a `loading` prop (spinner replaces the icon, `aria-busy`, ignores clicks, keeps focus) used wherever a button starts a job; leaving the page while a save is pending/failed or a user-started job runs asks for confirmation; uncaught errors and rejected promises are logged and toasted once per 5 s (cancelled work never); the error boundary only says "your edits are saved" when they are, a failing modal is toasted and skipped instead of blanking the app, and a lazy chunk that failed to load offers only _Reload_; photo thumbnails fade in once decoded (never again when a row re-mounts). Not done, on purpose: RUM/`web-vitals` (no backend), SWR caching (all data is local), breadcrumbs, route View Transitions, undo for _Remove from catalog_ and retry for failed exports (need data-model work).

**DD-10 — Visible feedback and motion (unreleased, decided).** The owner's click-through found pass 1 mostly invisible. Added: press feedback on every control, skeleton/spinner fallbacks (no more `fallback={null}`), idle and hover **preload** of the Library/Develop/modal/panel chunks (skipped on Data Saver and low-end devices; hover/focus on `[data-preload]` always preloads), smooth scrolling for single steps, the action HUD, View Transitions between screens, grid list animation, **Undo for Remove from catalog** (toast 8 s and Ctrl/Cmd+Z in Library; same ids and positions; never for Delete from disk) and **Retry failed** for exports (toast action and a button in the mobile export sheet; re-exports only the failed photos as a new batch and keeps their `{Sequence}` numbers so successes are not overwritten). Not done: a Welcome drop zone (there is no project to import into yet), and a latin-font preload (Welcome LCP is render delay only, CLS 0).

## 12. Revision history

| Version | Date       | Change                                                                                                    |
| ------- | ---------- | --------------------------------------------------------------------------------------------------------- |
| 0.1     | 2026-09-19 | First draft: identity, tokens, components, layouts, accessibility, i18n; brand assets and concept renders |
| 0.2     | 2026-10-21 | Feedback pass: toast live regions, exit motion, motion tokens, screen-change focus, DD-09                 |
| 0.3     | 2026-10-21 | Visible feedback and motion, Reduce motion setting, Undo remove, Retry export, View Transitions, DD-10    |
| 0.4     | 2026-12-13 | UI polish pass: §5.1 sizes match the code, §7 phone Develop chrome, sheet dialogs, scroll fades           |
