# ADR-0003 — One store from four cross-feature slices; feature-local state stays local

**Status:** Accepted (amended; amended again by [ADR-0020](0020-app-modules-core-shared-structure.md): still one store, now in `app/stores` with one file per slice) · 2026-09-19 (P0, WP-0.6).

**Context.** v1.3.0 has four slices `catalog / editor / ui / status`, persisted under localStorage key `lumen-store` with no `version` field.

**Decision.** Keep four slices and keep the slice name **`ui`** (SDD/PRD text saying `prefs` is corrected) so the persisted shape and every stored preference stay valid; add `persist` `version`/`migrate` in R2 (SRS-DAT-009). Persistence (`db-sync`) subscribes to the store; slices never import it.

**Consequences.** Compat tests pin the current persisted shape (`src/test/compat`). The `amber` accent (v1.3.0 default) and the legacy `system` theme need explicit migration rules (audit F-1, F-2).
