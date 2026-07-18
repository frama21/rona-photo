# LUMEN — Design System

> **Direction: "Darkroom Instrument."** LUMEN is a precision light-measurement
> instrument. The chrome is a machined graphite body; the photograph is the
> readout. One warm accent — sodium amber — is the single bold move: it means
> _active / primary / selected_ everywhere. A cool cyan signal owns focus, kept
> distinct so the two never blur and the app never signals state by hue alone.

A _lumen_ is the SI unit of luminous flux. The name sets the brief: an
instrument that measures and shapes light. Every decision below serves that
thesis and the prime directive of a photo tool — **the UI recedes so the photo
dominates.**

---

## 1. Principles

1. **The photo is the hero; the chrome is the instrument body.** Surfaces are
   near-black graphite so images carry all the contrast in the frame.
2. **Spend boldness in one place.** Sodium amber is the only saturated colour in
   the UI. It appears only where it carries meaning (primary action, current
   selection, active tool, live values). Everything else is graphite and bone.
3. **Numbers are readouts.** Every value — EV, f-stop, shutter, ISO, dimensions,
   zoom, percentages — is set in instrument mono, like a light meter's LCD.
4. **Motion is exposure.** Content _develops_ from black rather than popping in.
5. **Accessibility is a floor, not a finish.** AA contrast in both themes,
   always-visible focus, reduced-motion honoured (including JS animation).

---

## 2. Colour

Tokens live in [`src/app/styles/tokens.css`](../src/app/styles/tokens.css) as
HSL triplets consumed via `hsl(var(--token))`, mapped to Tailwind utilities by
`@theme inline` in `globals.css`. **Dark is the primary experience**; light is a
hand-tuned "daylight bench." Both clear WCAG AA — `--muted-foreground` and
`--ring` are the gating tokens and were tuned, not defaulted.

### Palette (dark / primary)

| Role                    | Token                         | Value            | Hex ≈     |
| ----------------------- | ----------------------------- | ---------------- | --------- |
| Graphite base           | `--background`                | `240 9% 4%`      | `#0A0A0D` |
| Darkroom stage          | `--canvas-bg`                 | `240 10% 3%`     | `#080809` |
| Carbon panel            | `--panel-bg`                  | `240 9% 7%`      | `#111116` |
| Ash hairline            | `--border` / `--panel-border` | `240 6% 15%`     | `#24242A` |
| Bone text               | `--foreground`                | `240 8% 93%`     | `#EAEAEE` |
| Muted text              | `--muted-foreground`          | `240 6% 66%`     | `#A3A3AD` |
| **Sodium accent**       | `--primary` / `--selection`   | `28 100% 62/60%` | `#FF9E4D` |
| Accent ink              | `--primary-foreground`        | `30 45% 9%`      | `#211405` |
| **Cyan signal (focus)** | `--ring`                      | `199 90% 60%`    | `#38BDF8` |

Light mode mirrors the intent: cool near-white (`--background 240 20% 99%`),
graphite text, and the **same sodium accent** — amber always pairs with dark
text (`--primary-foreground`), a lit-bulb look that never becomes low-contrast
white-on-amber.

### The two-colour state system

- **Amber = active / primary / selected / live.** Cascades through `--primary`
  (default Button, Progress fill, Switch/Checkbox checked, Slider range + thumb,
  Badge) and `--selection` (grid & filmstrip selection rings, active sidebar
  row, import drop target, the aperture mark's center).
- **Cyan = focus.** `--ring` draws every `:focus-visible` outline. Being a
  different hue from selection means keyboard focus is legible even on a selected
  item, and colour-blind users get a two-channel signal.
- **Neutral hover** stays neutral: `--accent` is a graphite grey, never the
  brand — so menus and ghost buttons don't flash amber on hover.

### Accent picker

Amber is the default accent (UID §14.4). Users may retune only `--selection`
(blue / violet / emerald / rose); `--primary` stays amber, so primary actions
keep the brand while selection can be personalised.

### Radius, border, shadow

`--radius: 0.375rem` (tightened from stock 0.5rem) reads as machined rather than
soft. Hairlines are 1px `--border`. Shadows are tight and near-black (an
instrument doesn't float). The single glow — `--glow-accent` — is reserved for
the boot mark and primary emphasis.

---

## 3. Typography

Three self-hosted variable fonts (CSP `font-src 'self'`; Workbox precaches the
woff2; weight axis only to keep the offline cache lean —
[`main.tsx`](../src/app/main.tsx)).

| Role    | Face               | Token            | Used for              |
| ------- | ------------------ | ---------------- | --------------------- |
| Display | **Space Grotesk**  | `--font-display` | Wordmark, hero        |
| Body    | **Inter**          | `--font-sans`    | All UI text, labels   |
| Mono    | **JetBrains Mono** | `--font-mono`    | Every numeric readout |

- **Wordmark:** `LUMEN` in Space Grotesk, `tracking-[0.16em]` in the navbar,
  `0.22em` in the hero — spaced like an instrument faceplate.
- **The light-meter readout (signature):** the active photo's exposure —
  `ƒ/2.8 · 1/250s · ISO 100 · 85mm` — rendered in mono in the navbar,
  context-aware (only when a photo carries EXIF, only where there's room).
- Type sizes and control heights are **unchanged** from the prior system: body
  is pinned at 14px and dense labels run 10–12px. A redesign that shrank them
  would drop captions below AA (see §6).

## 3a. The mark

One aperture mark ([`ApertureMark`](../src/shared/ui/aperture-mark.tsx)),
consolidated from two duplicated SVGs. The blades stroke in `currentColor`; the
center dot is the sodium accent — the "live light" that ties the wordmark to the
whole accent system. Used by the navbar, the Welcome hero, the route loader, and
(hand-inlined) the boot splash.

---

## 4. Motion — "develop"

Keyframes in [`globals.css`](../src/app/styles/globals.css); all CSS, so the
global `prefers-reduced-motion` block neutralises them. Framer-motion is wrapped
in `<MotionConfig reducedMotion="user">` so JS animation (the toast) honours the
preference too — a gap in the prior build.

| Utility           | Motion                                                | Where                                                                                   |
| ----------------- | ----------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `animate-develop` | brightness/contrast bloom + hair of scale, from black | Each page on mount — the Library↔Develop signature move reads as an exposure, not a cut |
| `animate-iris`    | aperture rotates + scales open                        | Boot mark, Welcome logo, route loader                                                   |
| `animate-rise`    | staggered fade-up                                     | Welcome hero (delays 80/160/240ms)                                                      |
| `animate-meter`   | a bar of light sweeps across                          | Indeterminate loaders                                                                   |

Restraint: no ambient loops, no parallax, no decorative motion. The develop
reveal is the one orchestrated moment; everything else is a quiet transition.

---

## 5. Loading & preload

A photo tool waits on real work — chunk loads, RAW demosaics, thumbnails,
exports. The loading language is one family: **the aperture irises in over a
light-meter sweep.**

- **Boot preloader** ([`index.html`](../index.html)): a pure-CSS splash (no
  inline script — the CSP forbids it; `style-src` allows the inline `<style>`)
  paints _before_ the JS bundle downloads. React's `createRoot` replaces
  `#root`, removing it. Themed graphite/bone so there's no flash.
- **Route loader** ([`RouteLoader`](../src/shared/ui/route-loader.tsx)): the
  branded Suspense fallback for the lazy Library/Develop chunks.
- **Skeletons** ([`Skeleton`](../src/shared/ui/skeleton.tsx)): shimmer keyed to
  `--muted`; used per grid cell while a thumbnail resolves.
- **Progress** ([`Progress`](../src/shared/ui/progress.tsx)): amber fill for
  imports/exports, announced via `role="progressbar"`.
- **Project open** now shows an "Opening project…" status on Welcome (previously
  only disabled buttons).

---

## 6. Accessibility guardrails

Baked into the palette rather than bolted on:

- **Contrast, both modes, hand-tuned.** `--muted-foreground` darkened in light
  (40%) and lifted in dark (66%) for AA margin on the most-used secondary text.
  Amber always carries dark text; status colours darkened in light mode.
- **Focus never disappears.** Cyan `--ring` at 2px is high-contrast on graphite
  and on white; it is a different hue from the amber selection so both read at
  once.
- **Never colour alone.** Selection is a ring (shape), not just a tint; primary
  actions have labels; the save indicator pairs a dot with text.
- **Reduced motion, fully.** CSS animations via the global `@media` block; JS
  animation via `MotionConfig reducedMotion="user"`.
- **Type & targets unchanged.** No shrunk type, no shrunk hit targets; mobile
  controls stay ≥44px.

---

## 7. What we deliberately did _not_ do

- No cream/serif editorial look, no single-acid-accent-on-black, no broadsheet
  hairline grid — the three generic "AI design" defaults. Amber-on-graphite with
  instrument mono and a film-develop motion signature is specific to a light
  tool, not a template.
- No maximalism. A precision instrument earns its identity through discipline:
  one accent, one motion signature, one mark. Everything else stays quiet.
