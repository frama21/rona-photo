# ADR-0005 — In-repo virtualisation core

**Status:** Accepted · 2026-09-19 (P0, WP-0.6) · Implemented 2026-09-20 (P1, WP-1.7): `shared/lib/virtual-list`, `virtual-grid`, `use-virtual-range`

**Context.** `@tanstack/react-virtual` is forbidden (D-07) and used in only two files (grid, filmstrip). The current grid renders at most 36 item nodes at 10k photos with p95 frame time 18–19 ms (P0 baseline).

**Decision.** A pure-TS `computeGrid` core plus a thin `useVirtualGrid` hook (SDD §10.6) with property tests.

**Consequences.** Must not regress the P0 baseline (gate: ≤ 60 nodes, p95 ≤ 20 ms). Grid semantics (`aria-rowcount`) are added in R3.
