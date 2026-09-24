# ADR-0016 — Size waiver for renderer backends and shader sources

**Status:** Accepted · 2026-09-19 (P1, WP-1.6)

**Context.** SRS-ARC-009 sets 400 lines per file and 250 per component unless an ADR waives it. After WP-1.6c, only four files exceed 400 lines (`scripts/guards-baseline.json` › `oversizedFiles`, enforced by `pnpm check:files`: no new oversized file, no growth). Four of them are the two renderer backends and their shader sources (`webgl-renderer`, `webgpu-renderer`, `shaders`, `webgpu-shaders`, 670–765 lines each).

**Decision.** These four files are waived for R1: they are one cohesive pass graph per backend, protected by the golden suite, and splitting them by pass (SDD §6.2, `webgl2/`, `webgpu/`, `passes/`) is a rendering-engine change that needs its own golden-verified step, not a mechanical cut. They may not grow. Every other file in `src/` is within the limit; a new oversized file fails `pnpm check:files`.

**Consequences.** The ratchet makes the debt visible and monotone: the count can only go down. A waiver here never covers new files.

**Amendment (P2, WP-2.8).** The i18n message catalogues (`src/shared/i18n/locales/{en,id}.ts`) are exempt from the 400-line guideline: they are flat data, one key per entry, and grow with the product's copy. They are checked by `check:i18n` instead.

**Amendment (2026-09-24, JSDoc lint).** Lines are counted as lines of code: blank and comment-only lines are excluded (`codeLines` in `scripts/check-file-size.mjs`), because every function now carries a required JSDoc block and documentation must not push a file over the limit. The baseline was re-recorded in that measure (shaders 482, webgl-renderer 611, webgpu-renderer 666, webgpu-shaders 526); the ratchet is unchanged: no new oversized file, no growth.
