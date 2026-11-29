# ADR-0001 — Feature-based structure with app / features / shared / engine

**Status:** Superseded by [ADR-0020](0020-app-modules-core-shared-structure.md) (app / modules / core / shared) · 2026-09-25. Originally accepted 2026-09-19 (P0, WP-0.6).

**Context.** The v1.3.0 tree is seven FSD layers (`app, pages, widgets, features, entities, shared, helpers`) with 17 widget folders and 16 files over 400 lines; the graph shows the renderer as the most connected code.

**Decision.** Adopt `src/{app,features,shared,engine}` with one `index.ts` public API per feature and the allowed feature graph in SDD §3.4, enforced by lint (the local oxlint `rona/element-types` rule) and `check:cycles`. Migration is by strangler seams (SDD §4.3), one seam per PR.

**Consequences.** Every import path changes once; aliases `@pages/@widgets/@entities/@helpers` disappear. P0 audit §1 corrected the file map; the two existing runtime import cycles must be removed while the renderer moves (baselined in `scripts/guards-baseline.json`).
