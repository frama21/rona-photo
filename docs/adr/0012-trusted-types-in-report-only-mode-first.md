# ADR-0012 — Trusted Types in report-only mode first

**Status:** Accepted · 2026-09-19 (P0, WP-0.6)

**Context.** LibRaw's Emscripten glue and ONNX Runtime may use dynamic code.

**Decision.** Ship `require-trusted-types-for 'script'` as report-only in R4; never add `'unsafe-eval'`.

**Consequences.** Enforcement only if the report is clean.
