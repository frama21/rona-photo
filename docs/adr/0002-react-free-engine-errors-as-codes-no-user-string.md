# ADR-0002 — React-free engine; errors as codes; no user strings

**Status:** Accepted · 2026-09-19 (P0, WP-0.6)

**Context.** Renderer, codecs, colour, AI and platform code are entangled with `@app/store` types today (`renderer.ts` imports `GpuBackend` from the store) and throw English messages.

**Decision.** `src/engine` imports no React, DOM-UI or store code and runs in a worker; it throws/returns `E_*` codes that the UI translates (REQ-I18-001).

**Consequences.** The `GpuBackend` type moves into the engine. Golden images (ADR-0009) must be green before the move (SRS-BL-013).
