# R1 release report — restructure and performance foundation (P1 exit)

Date: 2026-09-20 · Branch `refactor/revamp-p1` · Scope: WP-1.1 … WP-1.11 ([p1-progress.md](p1-progress.md)).
R1 changes no user-visible behaviour; the evidence for that is the golden suite (54 renders, per backend), the v1.3.0 compatibility corpus with its frozen hydrate, and 16 e2e flows.

## 1. Exit gate (SRS P1 / R1 test cases)

| Area                               | Test cases                     | Status           | Evidence                                                                                                                                                                                                                                                                                                                                  |
| ---------------------------------- | ------------------------------ | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Structure and boundaries           | TC-001…005, 008, 159           | Met              | `src/` = `app, features, shared, engine` (+ `test/`); 15 features, all `migrated`; `check:features` (DAG + layout), `check:cycles` (0), `check:deps` (16 legacy Radix, 0 new), `check:dist`, `arch-rules.test.mjs`. ADR-0017.                                                                                                             |
| Routing                            | TC-009                         | Met              | Typed route table + history sync (`app/routing`, 7 unit tests), 2 e2e (Back closes overlay first; stale deep link). WP-1.8.                                                                                                                                                                                                               |
| Virtualisation                     | TC-010, 090, 091               | Met              | In-repo core, 11 unit/property tests, 2 e2e on 3,000 photos; `@tanstack/react-virtual` removed. Gate: ≤ 60 item nodes (36 measured), grid p95 ≤ 20 ms (18). WP-1.7.                                                                                                                                                                       |
| Render engine                      | TC-025, 096…100, 102           | Met, one partial | Golden suite (54) passes on the extracted engine; `RenderController`/`RendererLease` unit-tested; WebGL2 LUT bug fixed. Partial: no golden case for an AI-mask bitmap uploaded mid-pass (TC-025) — masks are covered by brush/linear/radial/compound cases.                                                                               |
| Data and schema                    | TC-023, 028, 105…108, 110, 149 | Met, one partial | Compat corpus + frozen v1.3.0 hydrate, schema version + forward-only migrations, `.bak` backup, newer DB read-only, sharding and truncated-file recovery tests. Partial (TC-149): interrupted _import/export_ is not simulated; TC-029 (dotfile DB not imported) is implemented (`filesystem-api`) but I did not locate a dedicated test. |
| Quality gates                      | TC-045, 137, 140, 151          | Met              | Test-before-move backfill (WP-1.2); perf gates (`check:perf`), size gates (per chunk + initial JS 220.8 of 252 KB), coverage ratchet (`check:coverage`).                                                                                                                                                                                  |
| **Long tasks off the main thread** | **TC-104**                     | **Not met**      | Only export runs in a worker. LibRaw and ONNX run in workers; measured on a RAW sample: import 0 long tasks, Develop open 2 (~590 and ~400 ms, mostly the JS `toImageData` copy). See ADR-0018 addendum.                                                                                                                                  |

## 2. Performance against the P0 baseline (REQ-PRF-006)

Same harness and profiles as P0 (production build, SwiftShader, low-end = 4× CPU + Slow-4G). The slider-drag measurement was corrected to start after the 12 MP source has loaded (it previously let the first pointer event land on the image decode). Raw numbers: `perf/r1.json`; P0 reference: `perf/baseline.json`.

| Metric                                   | P0 desktop | R1 desktop | P0 low-end | R1 low-end |
| ---------------------------------------- | ---------- | ---------- | ---------- | ---------- |
| LCP (ms)                                 | 120        | 53         | 2,633      | 2,562      |
| Open 10k → grid (ms)                     | 585        | 617        | 1,364      | 1,358      |
| Grid scroll frame p95 (ms)               | 17         | 18         | 18         | 18         |
| Grid item nodes at 10k photos            | 36         | 36         | 36         | 36         |
| Slider drag: scripting ms per frame      | 42.1       | 41.5       | 46.1       | 47.4       |
| Slider drag: slow interactions (> 16 ms) | 35         | 28         | 27         | **5**      |
| Slider drag: max interaction (ms)        | 64         | 64         | 112        | **16**     |
| Initial JS on Welcome (KB gzip)          | —          | 220.8      | —          | 220.8      |

React work per slider tick (dev build, `hot-path` flow): 27 ms → 2.7 ms (Develop tree isolated from per-tick re-renders, histogram outside React, React Compiler on).

**Honest reading.** The gain that is real and measured is interaction latency: on the low-end profile slow interactions fell 27 → 5 and the worst interaction 112 → 16 ms. The three metrics REQ-PRF-006 names — grid scroll frame time, slider-drag _scripting_ time, open-project time — are **unchanged** on this harness (within noise): the grid was already at the frame budget and the slider's scripting time is dominated by software GL (audit F-17), which no React change moves. Showing a gain there needs a real-GPU device baseline. No gate regressed.

## 3. Decisions taken in P1 that changed the plan

- SRS-ENG-003 amended (tolerance per backend) and perf thresholds accepted (P0).
- WebGL2 LUT bug fixed in P1 with a deliberately re-blessed reference (WP-1.3).
- Feature migration added as WP-1.11 after this gate found it undone; graph amended (ADR-0017).
- React Compiler adopted (ADR-0014); three chunk budgets raised by the measured amounts.
- Heap gate: forced GC before reading, threshold 100 → 80 MB (harness fix, p1-progress 1.11).

## 4. Carried into P2 / open

| Item                                                                                                                                                                                                                 | Where                                    |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Move the RAW `toImageData` copy off the main thread (Develop open: 2 long tasks, ~590/~400 ms; RAW sample now in `e2e/fixtures/raw`); tighten the long-task bound with the real-GPU baseline (SRS-ENG-010, ADR-0018) | With the device / sample                 |
| Real-GPU device baseline for slider/INP; then re-check REQ-PRF-006 metrics (F-17)                                                                                                                                    | With the device                          |
| F-8/F-9 WebGL2 vs WebGPU geometry/grain divergence                                                                                                                                                                   | P2 (golden per backend keeps it visible) |
| F-14 unnamed slider thumb, F-21 crop keys and drag-only interaction (WCAG 2.5.7)                                                                                                                                     | WP-3.1                                   |
| F-15 CSP blocks the inlined JetBrains font                                                                                                                                                                           | WP-2.1 (font swap)                       |
| `amber` accent and legacy `system` theme migration                                                                                                                                                                   | WP-2.1                                   |
| Tighten the `develop`/`shortcuts` chunk budgets (sizes fell after the migration)                                                                                                                                     | Next size review                         |
| The CI workflow has never run on GitHub                                                                                                                                                                              | On first push                            |

## 5. Verdict

R1 is **releasable as a refactor**: behaviour parity and all structural, data and quality gates are green. Exceptions, recorded rather than waived: the REQ-PRF-006 improvement is shown for interaction latency but not for the three named metrics on the software-GL harness (needs a real-GPU device), and the RAW half of SRS-ENG-010 is now measured (import clean; Develop open has two ~400-590 ms long tasks, see ADR-0018 addendum). (An earlier draft of this report said RAW/AI ran on the main thread; that was wrong — it looked only for `new Worker` in `src/` and missed the workers inside `libraw-wasm` and onnxruntime.)
