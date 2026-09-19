# ADR-0009 — Golden images on a deterministic software renderer; enforced per backend

**Status:** Accepted (amended by measurement) · 2026-09-19 (P0, WP-0.6)

**Context.** P0 measured 4 repeated renders × 27 cases × 2 backends on Chromium + SwiftShader: bit-identical. WebGL2 and WebGPU differ on geometry, grain and one combined edit (audit F-8…F-10) and WebGL2's LUT is broken for common sizes (F-7).

**Decision.** Compare each backend with its own references (max 2/255, mean 0.05/255, `e2e/golden/tolerance.json`); report cross-backend parity with a shrinking allow-list; cases with a known v1.3.0 defect have no blessed reference (`knownDefect`). SRS-ENG-003 is amended accordingly.

**Consequences.** References were generated on macOS/arm64; the CI `golden` job is non-blocking until Linux reproduces them. Real-GPU coverage is still missing (F-12, risk D-02).
