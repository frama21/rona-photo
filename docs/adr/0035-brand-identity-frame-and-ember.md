# ADR-0035 — New brand identity: the frame and the ember light; Ember is the default accent

**Status:** Accepted · 2026-10-24 (owner decision, after four design rounds). Supersedes ADR-0034 decision 4 (the
stroke-drawn wordmark and the two-ring mark). Amends SRS-DSN-005 (the default accent).

**Context.** The mark (two overlapping rings with a blue lens) was drawn for the old name, LUMEN ("light", "lens"); under
RONA it carried no meaning:

- it was close to Mastercard and to Venn-diagram "collaboration" marks;
- it relied on a blue gradient that turned into an eye or two rings in one colour;
- its 0.8 px rings blurred at 16 px;
- its 1.6 : 1 shape wasted a square app icon.

Blue is also the category's colour (Lightroom and most editors). The owner asked for a minimalist, responsive,
memorable logo. They picked direction "Frame + Light", variant L1 Soft Layer, with the light in ember.

**Decision.**

1. **The mark** is a soft-cornered square frame (the original photo, which RONA never changes) with an ember circle (the
   edit, the _rona_: Indonesian for a flush of colour) on its top-right corner, a clear gap between them. One shape
   says "non-destructive".
   - **Small cut:** below 32 px a separate cut with a wider gap is used.
   - **Wordmark** (_SUPERSEDED by ADR-0036: a soft lowercase "rona"_): outlined geometric capitals with no font. Diagonals are snapped to 60° and 75°, and the O's counter is
     nudged up-right.
2. **The palette:** Ink `#111111`, Ember `#E5533D` and Paper `#F4F4F5`, as the `--brand-*` tokens. They are not themed:
   the frame takes the text colour, and the light is always ember.
3. **One generator** owns the geometry: `scripts/build-brand.mjs` (`pnpm brand`). It draws the SVG masters and renders the
   PNG icons (Playwright Chromium) into `docs/assets/brand`. `pnpm icons` copies them to `public/` as before. The React
   component (`rona-mark.constant.ts`) carries the same numbers.
4. (SUPERSEDED by ADR-0039: the picker is ember, teal and blue, and the fill and strong tokens replace the tuned UI accent.) **Ember is the default accent**, and blue becomes one of five choices (ember, blue, violet, emerald, rose).
   - The UI accent is a tuned ember, not the logo's: `#B9471B` light (5.1 : 1 on `--surface-1`) and `#FF8F5E` dark (7.0 : 1).
   - Both sit at a hue of about 17°, clearly apart from `--danger` (about 3°), so a primary button never reads as a
     destructive one.
   - A missing or unknown accent id now maps to `ember`.

**Consequences.**

- **No preference migration.** `rona-store` only exists since the unreleased rename (ADR-0034), so nobody's saved
  "blue" came from the old default. A v1.3.0 store's retired "amber" now loads as ember. The persisted-store oracle's
  first-visit and v1.3.0 snapshots changed in `accentColor` only.
- **Many screens change colour.** Every screen that shows the accent changes, so the screenshot baselines
  (`pnpm test:visual`) change with it.
- **Contrast.** Ember is 3.7 : 1 on white: fine for the logo and large accents, not for body text (the UI uses the
  tuned accent).
- **Brand files.** They keep their names, so `index.html`, the manifest and the docs did not change. The stale C2PA
  manifests are gone (the new SVGs carry no metadata).
