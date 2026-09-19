# LUMEN — Engineering Principles

The rules this codebase actually follows, each illustrated with real code you
can open. These are descriptive, not aspirational: every example below is a
pattern already in `src/`. When you add code, match the pattern.

---

## Clean Code

Small, single-purpose functions; names that read as intent; comments that
explain _why_ (the non-obvious decision), never _what_ (which the code already
says).

- **Decomposed rendering in the histogram.**
  [`src/features/develop/histogram/ui/HistogramWidget.tsx`](../src/features/develop/histogram/ui/HistogramWidget.tsx)
  never draws inline. The pixel work is split into pure helpers —
  `smoothBins()`, `curvePoints()`, `traceCurve()`, `draw()`, `zoneAt()` — so the
  React component body is orchestration and event wiring only. Each helper does
  one thing and is testable without a canvas.
- **Comments carry the rationale, not the mechanics.** `normalizeTheme()` in
  [`src/app/store/slices/ui-slice.ts`](../src/app/store/slices/ui-slice.ts) is
  three lines, but its doc block explains the real reason it exists — the
  pre-paint `theme-init` script and this function must resolve to the same value
  or the app flashes light↔dark on load. Likewise the leading-dot on
  `PROJECT_DB_FOLDER_FILENAME` in
  [`src/shared/config/constants.ts`](../src/shared/config/constants.ts) is
  annotated as _load-bearing_ (`scanDirectory` skips dotfiles, so the DB is
  never re-imported as a photo) — a fact no reader could infer from the string.
- **One source of shipped defaults.** `DEFAULT_PREFERENCES` in
  [`ui-slice.ts`](../src/app/store/slices/ui-slice.ts) is defined once and reused
  by both the initial state and `resetPreferences()`, with a comment telling the
  next contributor that a new persisted preference belongs there too — so "Reset
  to Defaults" can't silently drift from the shipped state.

---

## YAGNI

Build for what the product does now; don't carry machinery for a case that
isn't shipping.

- **The `system` theme was removed, not maintained.** `Theme` is
  `'light' | 'dark'` ([`src/app/store/types.ts`](../src/app/store/types.ts)).
  Rather than keep tri-state resolution, media-query listeners, and an extra UI
  control alive, the retired value survives only as a one-line migration in
  `normalizeTheme()` — old persisted stores holding `'system'` collapse to dark.
- **No DNG export — a half-answer is worse than none.** "Linear DNG with applied
  edits" was cut from the export formats
  ([`docs/IMPLEMENTATION_STATUS.md`](IMPLEMENTATION_STATUS.md)): LUMEN's edits are
  display-referred and non-linear, so writing them into a "linear DNG" wrapper
  would be incoherent, and a faithful one needs colour science the app does not
  have. Rather than ship a misleading toggle, no DNG option appears in the export
  dialog — the feature waits until there is a real, coherent deliverable.
- **One preview variant, not the spec's two.** The PRD names a fixed 1920/3840
  preview pair; LUMEN writes a single preview at the project's chosen long edge,
  and the comment on `PREVIEW_RESOLUTION_CHOICES` in `constants.ts` justifies it
  — a second variant would double import time and preview storage for every
  catalog, and only a 4K display can distinguish them, so 3840 is offered as a
  _choice_ instead of a mandatory second render.

---

## DRY

A value or a shape lives in exactly one place; everything else references it.

- **One brand mark.** [`ApertureMark`](../src/shared/ui/aperture-mark.tsx) was
  consolidated from two duplicated logo SVGs and is now the single source used by
  the navbar, the Welcome hero, and the route loader
  ([`route-loader.tsx`](../src/shared/ui/route-loader.tsx)). The blades stroke in
  `currentColor` and the center dot reads `hsl(var(--selection))`, so one
  component restyles every appearance of the mark.
- **The design-token cascade.** A colour is authored once as an HSL triplet in
  [`src/app/styles/tokens.css`](../src/app/styles/tokens.css), mapped to a
  Tailwind utility by `@theme inline` in
  [`globals.css`](../src/app/styles/globals.css), and consumed as
  `hsl(var(--token))` everywhere. Changing `--primary` restyles the default
  Button, the Slider range, the Switch, and Progress in one edit; the accent
  picker retunes _only_ `--selection` and the whole selection system follows.
- **Shared formatters and class merger.** Every light-meter readout goes through
  [`src/shared/lib/format.ts`](../src/shared/lib/format.ts) —
  `formatAperture`, `formatShutter`, `formatFocalLength`, `formatBytes` — so
  `ƒ/2.8 · 1/250s` is formatted identically in the navbar, metadata panel, and
  filmstrip. Class composition is likewise centralised in
  [`cn()`](../src/shared/lib/cn.ts) (`twMerge(clsx(...))`), and Button styling is
  declared once via `cva` in [`button.tsx`](../src/shared/ui/button.tsx).

---

## KISS

Prefer the plainest solution that is correct. Reach for a helper or a library
only when it removes real complexity.

- **A deterministic one-liner beats a state machine.** `normalizeTheme()` is
  `value === 'light' ? 'light' : 'dark'`
  ([`ui-slice.ts`](../src/app/store/slices/ui-slice.ts)) — no enum table, no
  fallthrough map. Anything unexpected resolves to dark, which is exactly the
  contract the pre-paint script needs.
- **Formatters are hand-written, not libraried.** `formatBytes` and
  `formatShutter` in [`format.ts`](../src/shared/lib/format.ts) are a few lines
  of arithmetic with sensible `—` fallbacks; no `Intl.NumberFormat` juggling, no
  units dependency.
- **Loaders are declarative and tiny.**
  [`RouteLoader`](../src/shared/ui/route-loader.tsx) and
  [`SkipLink`](../src/shared/ui/skip-link.tsx) are single-return components with
  no props ceremony — the animation lives in CSS keyframes, so the component just
  names the utility class.

---

## Semantic

Semantic HTML and ARIA for meaning; design tokens instead of magic values;
names that describe the thing.

- **No hardcoded colours in the DOM — tokens only.** Styling is `hsl(var(--…))`
  throughout ([`tokens.css`](../src/app/styles/tokens.css) →
  [`globals.css`](../src/app/styles/globals.css)). The _one_ documented exception
  is canvas pixels: `CHANNELS` and `LUMA_FILL` in
  [`HistogramWidget.tsx`](../src/features/develop/histogram/ui/HistogramWidget.tsx) are
  literal RGB, and the comment states why (the token rule governs DOM styling; a
  2D canvas needs literal colours). The exception is named, so it can't be
  mistaken for drift. Magic layout numbers are tokens too — the z-index scale
  (`--z-modal`, `--z-toast`, …) and spacing scale in `tokens.css` replace bare
  `500` / `800`.
- **Landmarks and labelled regions.** Each page renders a real
  `<main id="main-content">`
  ([`LibraryPage.tsx`](../src/features/library/ui/LibraryPage.tsx),
  [`DevelopPage.tsx`](../src/features/develop/ui/DevelopPage.tsx),
  [`WelcomePage.tsx`](../src/features/welcome/ui/WelcomePage.tsx)), and the chrome is
  a set of `aria-label`led regions (`Filmstrip`, `Adjustments`,
  `Catalog sidebar`, `Status bar`, `Metadata panel`). Those labels do double duty:
  the Lights-Out utility in [`globals.css`](../src/app/styles/globals.css) dims
  chrome by selecting `header, aside, [role='toolbar'], [aria-label='Filmstrip']…`
  — semantics the feature relies on, not decoration.
- **Names describe the readout.** `DRAG_ZONES`, `SMOOTH_RADIUS`, `LUMA_FILL`,
  `zoneAt()` in the histogram; `ClippingIndicator` with a `Shadow clipping` /
  `Highlight clipping` label. Nothing is `data1` or `handleThing`.

---

## A11y (Accessibility)

Accessibility is designed into the tokens and components, per
[`docs/Design.md §6`](./Design.md), not bolted on afterward.

- **Focus is a second colour channel.** `:focus-visible` draws a 2px cyan
  outline from `--ring` ([`globals.css`](../src/app/styles/globals.css)), a
  different hue from the amber `--selection`. A grid cell
  ([`GridItem.tsx`](../src/features/library/grid/ui/GridItem.tsx)) carries
  `focus-visible:ring-ring` (focus, cyan) _and_ `ring-selection` (selected,
  amber) at once, plus a `Check` glyph on the selected item — so state is never
  signalled by hue alone, and keyboard focus stays legible on an already-selected
  photo. The cell is also a proper `role="option"` with `aria-selected` and
  `aria-label`.
- **Reduced motion, including JS animation.** The global
  `@media (prefers-reduced-motion: reduce)` block neutralises every CSS keyframe
  ([`globals.css`](../src/app/styles/globals.css)), and
  `<MotionConfig reducedMotion="user">` in
  [`App.tsx`](../src/app/App.tsx) extends the same honour to framer-motion (the
  toast) — closing a gap where JS-driven animation used to move regardless.
- **Skip-link paired with the landmark.** [`SkipLink`](../src/shared/ui/skip-link.tsx)
  targets `#main-content`, which every page's `<main>` provides — a working
  WCAG 2.4.1 bypass, visually hidden until focused.
- **Comfortable touch targets.** Interactive rows and buttons are `h-11` / `min-h-11`
  (44px) on mobile and tighten to `md:h-7` on desktop — see
  [`Filmstrip.tsx`](../src/features/develop/filmstrip/ui/Filmstrip.tsx),
  [`CatalogSidebar.tsx`](../src/features/library/sidebar/ui/CatalogSidebar.tsx),
  and [`HistoryPanel.tsx`](../src/features/history/ui/HistoryPanel.tsx).
- **AA contrast, hand-tuned in both themes.** `--muted-foreground` is darkened to
  `40%` in light and lifted to `66%` in dark; `--ring` and the status colours were
  tuned rather than defaulted; amber always pairs with dark `--primary-foreground`
  so a primary action is never low-contrast white-on-amber
  ([`tokens.css`](../src/app/styles/tokens.css)).
- **Announced status regions.** The route loader is `role="status"` with an
  `aria-label`; the histogram container is `role="img"` /
  `aria-label="Histogram"`, and the pointer-drag overlay on top of it is
  `aria-hidden` because every value it touches already has a labelled, keyboard
  slider in the panel below — so assistive tech isn't handed a second unlabeled
  control over a canvas.

---

## Structural cleanliness — FSD import boundaries

Feature-Sliced Design is enforced by tooling, not convention.
[`eslint.config.js`](../eslint.config.js) configures `boundaries/element-types`
with a strict `default: 'disallow'` allow-list over
`app → pages → widgets → features → entities → shared`. Enforcement is only real
because the config also registers an `import/resolver` (the TypeScript resolver
reading `tsconfig.app.json`): without it, `eslint-plugin-boundaries` cannot map
the `@app/…` path aliases every import uses, and the rule silently never fires.
A probe import from `entities` into `widgets` raises `boundaries/element-types`,
confirming the rule is live.

Two exceptions are modelled explicitly rather than left to drift:

- **The global store is its own layer.** The Zustand store lives in `app/store`
  but is consumed app-wide, so it is registered as a distinct `store` element
  (listed before `app`, since the first pattern wins). `pages`, `widgets`,
  `features` and `app` may import `store`; the store may reach the data/service
  layers (`features`, `entities`, `shared`, `helpers`) but not the UI above it.
  `entities` and `shared` still may not touch it — an entity importing the store
  errors, keeping the lowest layers pure.
- **Helpers import entity types.** The decoders in `helpers` produce
  entity-shaped data (`ImageRecord`, `ExifData`), so `helpers` may reach
  `entities` (types) and `shared` — nothing higher.

`entities` cannot import `widgets`; `shared` may import nothing but `shared`.
Layers expose a public API through `index.ts` barrels (across `src/`), so the
rest of the app imports from `@features/image-processing`, never from a file two
directories deep. This keeps dependency direction one-way and makes a layer
replaceable in isolation.

---

## How to add a feature without violating these

1. **Place it in the right FSD layer** and export through the slice's `index.ts`
   barrel. If ESLint's `boundaries/element-types` complains, your dependency
   direction is wrong — fix the design, don't suppress the rule.
2. **Style with tokens.** Use existing `hsl(var(--…))` tokens / Tailwind
   utilities. Need a new colour? Add it to
   [`tokens.css`](../src/app/styles/tokens.css) for both themes and check AA — no
   literal hex in the DOM. (Canvas pixels are the only exception, and you must
   comment it.)
3. **Reuse before you write.** Reach for `format.ts`, `cn()`, `ApertureMark`, and
   the `shared/ui` primitives (`Button`, `Slider`, `Dialog`) before adding your
   own. A value used twice becomes one constant.
4. **Ship the simplest correct version.** Don't add options, variants, or
   migration machinery for a case that isn't in scope. If a value is persisted,
   put its default in `DEFAULT_PREFERENCES`.
5. **Treat persistence identifiers as data contracts** (`lumen-store`,
   `.lumen-db.json`, `.lumen.json`, IndexedDB/OPFS keys, the shard marker).
   Renaming one orphans existing user data, so if you must change it (e.g. a
   rebrand) pair the rename with a migration — or accept and document the reset.
6. **Meet the a11y floor:** semantic element or correct ARIA role + label;
   `focus-visible` ring; state shown by shape as well as colour; ≥44px touch
   targets on mobile; and let the global reduced-motion handling stand — use CSS
   keyframes or framer-motion under the existing `MotionConfig`.
7. **Comment the _why_, not the _what_** — reserve comments for the non-obvious
   decision a future reader would otherwise undo.
