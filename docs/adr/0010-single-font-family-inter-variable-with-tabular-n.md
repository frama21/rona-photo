# ADR-0010 — Single font family (Inter Variable) with tabular numerals

**Status:** Accepted · 2026-09-19 (P0, WP-0.6)

**Context.** Three families ship today; Vite inlines a JetBrains Mono subset as a `data:` URI that the CSP `font-src 'self'` blocks on every load (audit F-15).

**Decision.** Inter Variable only; remove Space Grotesk and JetBrains Mono (also removes the CSP error).

**Consequences.** Readout alignment relies on `tabular-nums`; verify in the visual baselines.
