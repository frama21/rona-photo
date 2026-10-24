# ADR-0036 — The wordmark is a soft lowercase "rona"

**Status:** Accepted · 2026-10-24 (owner decision, concept A of three). Supersedes the "Wordmark" bullet of ADR-0035
decision 1; the mark, the palette and the generator stay as ADR-0035 decided.

**Context.** The owner didn't like the outlined capitals that came with ADR-0035. Their geometry had no tie to the
mark:

- a flat-top A;
- diagonals snapped to 60°/75°;
- a nudged O.

Three concepts were drawn and rendered side by side, each with the unchanged mark (the concept files were not kept):

- A: soft lowercase;
- B: wide light capitals;
- C: high-contrast capitals.

B's thin stems faded at 16 px and looked like a stock geometric font. C's 8-unit hairlines nearly vanished at 16 px.
A was picked.

**Decision.** The wordmark is "rona" in lowercase, built from outlines with no font.

- **Geometry:** x-height 100 and a monoline stroke of 19.
- **Terminals:** round, matching the frame's soft corners. The stems are capsules and the r's arm ends in a ball.
- **Bowls:** the o and the a's bowl are rings of radius 51.5, overshooting by 1.5.
- **Where it lives:** `LETTERS` and `WORDMARK_WIDTH` (386) in `scripts/build-brand.mjs`, copied into
  `rona-mark.constant.ts`.
- **Lockups:** the horizontal lockup sets the x-height at 125 beside the 256 mark (`LOCK_K` 1.25); the stacked lockup
  at 100 (`STACK_K` 1).

**Consequences.**

- **Brand files:** `pnpm brand` redraws the wordmark and lockup SVGs, the lockup PNGs and `brand-overview.png` in
  `docs/assets/brand`. The mark, the app icons and the favicons are byte-identical, so `public/` does not change.
- **App:** `RonaWordmark` (Welcome) picks up the new outlines; its viewBox stays 108 high. The accessible name stays
  "RONA".
- **Tests:** the Welcome screenshot baselines (`pnpm test:visual`) change.
- **Naming:** the product name is still written "RONA" in running text; only the wordmark is lowercase.
