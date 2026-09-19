# ADR-0015 — Storybook (narrowed) for component docs and interaction checks; screenshot baselines via Playwright

**Status:** Accepted · 2026-09-19 (P0, WP-0.6)

**Context.** One developer (D-15); the kit swap touches every component once.

**Decision.** Stories for the custom domain controls and the most-used components first (PRD cut line 1); screenshot baselines through Playwright (3 breakpoints × 2 themes × 2 locales) rather than a hosted service.

**Consequences.** Storybook is a new dev dependency; add it in P2 (WP-2.9), not before.
