# ADR-0044 — The size budget follows the restored features

**Status:** Accepted · 2026-11-15 (user rule: features that exist or existed are not changed, replaced, removed or hidden).

**Context.** Restoring features after the design-system migration (project menu, Copy diagnostics dialog, tool row, canvas
pill, filmstrip arrows and Sync pills, per-row slider reset) made the Welcome bundle 253,168 B gzip (budget 252,000) and
the Develop chunk 72,990 B (budget 72,900). The sidecar writer of the project menu was already moved to a dynamic import
and did not change the number.

**Decision.** `scripts/size-budget.json`: `__initial` 254,000 B and `develop` 73,500 B (the new size plus about 0.5 %). No
feature is removed or hidden to fit the budget.

**Consequences.** Later growth is still caught by the same guard. Trimming (more lazy loading, less duplication) stays a
backlog item and would lower the budget again.
