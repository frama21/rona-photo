# ADR-0018 — Long tasks are already off the main thread: measure, don't move

**Status:** Accepted · 2026-09-20 (P1, WP-1.10)

**Context.** The R1 gate check concluded that RAW decode and AI inference ran on the main thread (SRS-ENG-010) and proposed a WP to move them into workers. The conclusion was wrong: it searched `src/` for `new Worker`. `libraw-wasm` runs LibRaw in its own Web Worker (`raw-decoder.ts`), and `ai-session.ts` sets `ort.env.wasm.proxy = true`, so ONNX inference runs in ORT's proxy worker; export has its own worker. A trace of an AI subject mask on the production build shows ~4 ms of attributable JS and three main-thread long tasks (73, 78, 416 ms), the last being SwiftShader compiling the mask pass.

**Decision.** Do not add workers or an `engine/ai`/`engine/platform` move for this reason. Keep the requirement as a measured bound: `e2e/perf/long-tasks.spec.ts` fails if an AI op produces a main-thread task ≥ 700 ms on the software-GL harness; tighten it with the real-GPU baseline (F-17). Add a RAW sample to the test corpus to measure the RAW hand-off on the main thread. The `engine/platform` and `engine/ai` moves from SDD §3.1 stay on the roadmap for their structural value, not as a responsiveness fix.

**Consequences.** No WP-1.12. SRS-ENG-010 is met for AI and export by construction and measurement, and open for RAW only as a measurement.
