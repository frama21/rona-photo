# ADR-0013 — Forbidden-dependency guard (Radix, TanStack) — ratchet

**Status:** Accepted (implemented in P0) · 2026-09-19 (P0, WP-0.6)

**Context.** 17 forbidden packages exist today (16 Radix + `@tanstack/react-virtual`), so a hard ban would fail immediately.

**Decision.** `pnpm check:deps` fails on any forbidden package **not** in `scripts/guards-baseline.json`; the list shrinks per phase and becomes `[]` at the end of P2. Same ratchet for import cycles (`check:cycles`, 2 today) and bundle size (`check:size`).

**Consequences.** The baseline file is reviewed like code; growing it needs an ADR.
