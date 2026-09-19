# ADR-0004 — Routing by typed route table + history; no router dependency

**Status:** Accepted · 2026-09-19 (P0, WP-0.6)

**Context.** Four screens, no server URLs, and TanStack Router is forbidden (D-07).

**Decision.** A ~100-line route table over `history.pushState`, `React.lazy` screens, overlays closed before navigating back.

**Consequences.** We own back/forward edge cases and need e2e tests for them. The existing smoke e2e already fails at baseline (audit F-13) and must be repaired first.
