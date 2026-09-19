# ADR-0014 — React Compiler only after P1 measurement

**Status:** Accepted · adopted 2026-09-20 (P1, WP-1.9) · originally deferred 2026-09-19 (P0, WP-0.6)

**Context.** Hot paths must stay outside React reconciliation regardless (SRS-NFR-003/008). Slider-drag numbers from P0 are dominated by software GL (audit F-17) and cannot show a compiler benefit.

**Decision.** Evaluate in P1 on a real-GPU device; adopt only if the suite passes and the gain is measured.

**Consequences.** No decision until a valid baseline exists.

**Evaluation (P1, WP-1.9, 2026-09-20).** Measured with the `hot-path` flow (React render time per slider tick, dev build): 10.7 → 2.7 ms with the compiler, suite green, but +28 KB gzip on lazy chunks and +7 KB initial JS (three per-chunk budgets exceeded). The gain is React-side and does not depend on the GPU, so the missing real-GPU baseline does not invalidate it. **Not enabled**: an opt-in switch (`LUMEN_REACT_COMPILER=1`, `@rolldown/plugin-babel` + `babel-plugin-react-compiler` as devDependencies) exists for reproduction. Adoption needs an owner decision on the budget trade-off. Status stays _Accepted (deferred)_.
