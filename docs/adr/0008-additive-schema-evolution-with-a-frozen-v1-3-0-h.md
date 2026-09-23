# ADR-0008 — Additive schema evolution with a frozen v1.3.0 hydrate

**Status:** Accepted (amended) · 2026-09-19 (P0, WP-0.6)

**Context.** The DB already has `version: "1.0.0"` (string). The in-folder DB is never sharded; only OPFS/IndexedDB DBs are (>1,000 images, 500 per chunk).

**Decision.** Leave `version` untouched; add an optional numeric `schemaVersion` (absent ⇒ 1) and only additive fields. The verbatim v1.3.0 hydrate lives in `src/test/compat/frozen/` and the compat corpus is the rollback guarantee.

**Consequences.** Sharded-read quirks are pinned, not fixed (audit F-5). Never edit `frozen/`.
