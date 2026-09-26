# ADR-0008 — Additive schema evolution with a frozen v1.3.0 hydrate

**Status:** Accepted (amended) · 2026-09-19 (P0, WP-0.6)

**Context.** The DB already has `version: "1.0.0"` (string). The in-folder DB is never sharded; only OPFS/IndexedDB DBs are (>1,000 images, 500 per chunk).

**Decision.** Leave `version` untouched; add an optional numeric `schemaVersion` (absent ⇒ 1) and only additive fields. The verbatim v1.3.0 hydrate lives in `src/test/compat/frozen/` and the compat corpus is the rollback guarantee.

**Consequences.** Sharded-read quirks are pinned, not fixed (audit F-5). Never edit `frozen/`.

**Amendment · 2026-09-26 (ADR-0023).** EditSettings may gain fields after v1.3.0 when v1.3.0 ignores them on hydrate.
Each one is listed in `tests/compat/additive.ts` (`POST_V130_SETTINGS_FIELDS`) and gets its own rollback test. The
live-vs-frozen equality compares everything else. `frozen/` stays untouched.
