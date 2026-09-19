# ADR-0014 — React Compiler only after P1 measurement

**Status:** Accepted (deferred) · 2026-09-19 (P0, WP-0.6)

**Context.** Hot paths must stay outside React reconciliation regardless (SRS-NFR-003/008). Slider-drag numbers from P0 are dominated by software GL (audit F-17) and cannot show a compiler benefit.

**Decision.** Evaluate in P1 on a real-GPU device; adopt only if the suite passes and the gain is measured.

**Consequences.** No decision until a valid baseline exists.
