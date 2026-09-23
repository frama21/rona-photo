# ADR-0011 — Model manifest with SHA-256 verification

**Status:** Accepted · 2026-09-19 (P0, WP-0.6)

**Context.** Models are versioned only through `MODEL_VERSIONS`; a missing CNN falls back silently.

**Decision.** `public/models/manifest.json` with size, SHA-256 and licence; verify before creating an ONNX session; fail closed to the heuristic and tell the user (SRS-FTR-050…052).

**Consequences.** Hash verification costs one digest per model load (cached after first).
