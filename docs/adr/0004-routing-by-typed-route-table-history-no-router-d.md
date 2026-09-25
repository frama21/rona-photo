# ADR-0004 — Routing by typed route table + history; no router dependency

**Status:** Superseded by [ADR-0020](0020-app-modules-core-shared-structure.md) (path URLs via wouter, restore on refresh) · 2026-09-25. Originally accepted 2026-09-19 (P0, WP-0.6).

**Context.** Four screens, no server URLs, and TanStack Router is forbidden (D-07).

**Decision.** A ~100-line route table over `history.pushState`, `React.lazy` screens, overlays closed before navigating back.

**Consequences.** We own back/forward edge cases and need e2e tests for them. The smoke e2e that failed at baseline (audit F-13) was repaired first.

**Implementation (P1, WP-1.8, 2026-09-20).** `src/app/routing/`: `route-table.ts` (pure: `Route` = welcome/library/develop/compare, hash paths, `routeOf(state)`) and `history-sync.ts` (`startHistorySync`, wired in `app/init`). The store stays the source of truth: screen changes are mirrored with `pushState`; `popstate` closes any open overlay first (re-pushing the current entry so the URL still matches), otherwise applies the target route, falling back with `replaceState` when its prerequisites are gone (no project, no active photo, no 2–4 selection). Hash paths (`#/develop`) avoid server rewrites on the static PWA host. Screens were already `React.lazy`.
