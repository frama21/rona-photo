# Auto-Enhance CNN — Model Proposal

# LUMEN — Client-Side Photo Editor

**Version:** 0.3.0
**Date:** August 2026
**Status:** Shipped — trained, exported, and wired into the Light panel's Auto button (`src/features/ai-enhance/lib/auto-enhance-cnn.ts`)
**Purpose:** Recommend a concrete CNN architecture, training approach, and integration workflow to close FR-AI-001 (Auto-Enhance) and FR-AI-003 (Auto White Balance) from 🟡 (heuristic-only) to a real model-backed implementation, without changing any existing call sites.

Legend: ✅ implemented · 🟡 partial / simplified · ⏳ planned (not started) · 🧩 architecture ready (types/hooks in place, engine pending)

---

## Table of Contents

1. [Status Quo](#1-status-quo)
2. [Recommended Model](#2-recommended-model)
3. [Fallback Path (Lower Effort)](#3-fallback-path-lower-effort)
4. [Training Workflow](#4-training-workflow)
5. [Runtime Integration Workflow](#5-runtime-integration-workflow)
6. [UX: Progressive Enhancement](#6-ux-progressive-enhancement)
7. [Testing & Rollout](#7-testing--rollout)

---

## 1. Status Quo

`docs/IMPLEMENTATION_STATUS.md` marks both requirements 🟡, with the model layer 🧩 (architecture ready, engine pending) — confirmed identically across three separate audit passes (§4.2, §5g, §5h) as blocked purely on the missing model asset, not on missing engineering:

> "FR-AI-001 Auto-enhance | 🟡 | Histogram-statistics heuristic (...) — instant, fully client-side. CNN model 🧩 (`AISessionManager` ready)."
> "FR-AI-003 Auto WB | 🟡 | Gray-world estimator. Color-constancy model 🧩."
> "Needs an external asset — not bundled (graceful/heuristic fallback stays): Auto-enhance CNN, Auto-WB color-constancy model (...)"

`docs/PRD.md` §4.8 (FR-AI-001) specifies the target model directly:

> "Uses lightweight CNN model (**~5MB**) for scene analysis" — adjusting Exposure, Contrast, Highlights, Shadows, Whites, Blacks, Vibrance, Saturation, WB.

FR-AI-003: "AI-based WB estimation using color constancy model. Fallback to gray-world algorithm."

`docs/TDD.md` §8.1's original architecture table lists **one** shared row for this, not two separate models:

> "Enhancement | Custom lightweight CNN | ONNX | Auto-enhance, auto-WB"

This proposal follows that single-model architecture.

The current implementation (`src/features/ai-enhance/lib/auto-enhance.ts`) is a pure histogram/percentile heuristic — `computeAutoEnhance()` and `estimateAutoWB()` — explicitly documented in its own header comment as an "algorithmic fallback... the ONNX model path (`AISessionManager`) plugs in during Phase 3 without changing callers." This proposal is that Phase 3 plug-in.

### Why now, and for whom

`docs/PRD.md` §3.2's persona "Rizky" (Travel Content Creator) is the one persona explicitly tied to auto-enhance ("AI auto-enhance for quick baseline corrections") and is 60% mobile (iPhone 15 Pro Max), 40% laptop. This means the model's latency/size/memory budget must hold up on a phone, not just a desktop GPU — it cannot assume the more forgiving hardware of the "Maya" (desktop photographer) or "Dewi" (desktop team lead) personas.

Relevant non-functional constraints (PRD §5.1, §7.1, §7.2):

- Mobile memory budget: **< 1GB RAM**.
- Total AI-model cache budget across _all_ models: **~100MB**, cached in Cache Storage after first download.
- Browser-only, no cloud fallback, no Electron/native backend — "no image ever leaves the user's device" (PRD §2.3).
- Supported browsers include Mobile Safari (iOS 17+) and Mobile Chrome (Android 120+) — both without a mature WebGPU-for-ONNX story today.

---

## 2. Recommended Model

**A single custom-trained lightweight CNN regressor**, one ONNX graph, one forward pass, covering both tone (FR-AI-001) and white balance (FR-AI-003) — matching the TDD's one-model architecture and the PRD's single "~5MB" budget line.

### 2.1 Architecture

| Aspect               | Choice                                                                                                             | Rationale                                                                                                                                                                                         |
| -------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Backbone             | MobileNetV3-Small, width multiplier ≈0.35–0.5, ImageNet-pretrained then fine-tuned                                 | Depthwise-separable convolutions are cheap under a WASM CPU execution provider (no GPU/WebGPU dependency needed); this is the standard "mobile-first" CNN family for exactly this constraint      |
| Alternative backbone | Bespoke 5-block depthwise-separable CNN + global-average-pool, trained from scratch                                | If ImageNet pretraining weights add unwanted size/complexity; slightly higher training-data requirement to reach comparable accuracy                                                              |
| Input                | Downsampled analysis bitmap, 224×224, CHW float32                                                                  | Same resize class as `ai-mask.ts`'s `drawToSquare` preprocessing — a fixed small square is enough for a global scene-analysis regression (unlike segmentation, no dense spatial output is needed) |
| Output head          | Single ~10-dim vector: `exposure, contrast, highlights, shadows, whites, blacks, vibrance, saturation, temp, tint` | Directly matches the numeric fields `computeAutoEnhance` already returns (`Partial<EditSettings>`) — no new field types, no new UI                                                                |
| Output scaling       | Trained on values normalized to `[-1, 1]`; inference inverse-scales to each field's real range                     | Mirrors the `min`/`max` already defined per-field in `LIGHT_PARAMS`/`COLOR_PARAMS` (`src/entities/adjustment/model/defaults.ts`) — the network never needs to know slider units                   |

### 2.2 Size & license budget

| Model                                      | Size       | License                                                     |
| ------------------------------------------ | ---------- | ----------------------------------------------------------- |
| Expected: this model (fp32)                | ~1–3MB     | Original weights — no license constraint from training data |
| Expected: this model (INT8/fp16 quantized) | ~0.5–1.5MB | —                                                           |
| PRD target                                 | ~5MB       | Comfortable headroom                                        |
| Precedent: `picodet-s.onnx`                | 4.6MB      | Apache-2.0                                                  |
| Precedent: `u2netp.onnx`                   | 4.4MB      | Apache-2.0                                                  |

Because the weights are trained in-house rather than adapted from a restrictively-licensed release, there is no attribution burden (unlike `denoise.onnx`'s CC-BY-4.0 requirement) — consistent with the team's stated preference for Apache-2.0/MIT-tier models (called out twice in `IMPLEMENTATION_STATUS.md` for the masking pair).

---

## 3. Fallback Path (Lower Effort)

If training resources (compute, dataset licensing review, ML engineering time) aren't available in the near term, ship **Auto-WB only** first:

- Adopt an existing lightweight color-constancy architecture — **FC4** (Fully Convolutional Color Constancy with Confidence-Weighted Pooling, SqueezeNet backbone), ~3MB, well within budget.
- Leaves tone/exposure (FR-AI-001) on the current heuristic (`computeAutoEnhance`) unchanged.
- Ships as its own `MODEL_VERSIONS` entry and probe-gated call site, independent of the combined-model work — a real Phase A, not just a footnote, and does not block or conflict with later replacing it with the combined model in §2.

Trade-off: this only closes FR-AI-003, and requires re-doing the work when/if the combined model (§2) later subsumes it. Recommended only if the combined model's training timeline is uncertain.

---

## 4. Training Workflow

Implemented in [`training/auto-enhance-cnn/`](../training/auto-enhance-cnn/) — a standalone
folder outside `src/`, so it is untouched by the Vite build, the FSD import-boundary lint
rules, and `tsconfig`. Nothing in the web app imports from it; only the exported `.onnx`
and its `param_spec.json` cross over.

**End-to-end through a differentiable renderer**, not two-stage label fitting:

```
photo → CNN → 10 params → differentiable renderer → L1 vs Expert C
          ▲                                              │
          └───────────────── backprop ───────────────────┘
```

An earlier draft of this section specified fitting per-image parameter labels offline and
then regressing to them, on the assumption that a differentiable renderer would be needed
otherwise. That assumption was wrong: every operation in `FRAG_ADJUST` is elementwise
(`pow`, `clamp`, `smoothstep`, `abs`, `exp2`), so the shader ports directly to
differentiable PyTorch (`training/auto-enhance-cnn/lumen_render.py`). Training end-to-end
removes ~5,000 per-image optimisations and eliminates train/serve skew outright — the model
is optimised against the exact transform its predictions will drive at inference.

1. **Dataset**: MIT-Adobe FiveK (5,000 raw DNGs, each retouched by 5 professionals).
   Expert C is the target — the field-standard choice in comparable published work
   (Exposure, Deep Photo Enhancer, HDRNet, 3D-LUT), which keeps results comparable.
   Inputs decode via `rawpy` with `no_auto_bright=True`; auto-brightening would silently
   pre-apply part of the correction the model is supposed to learn.
2. **Renderer port**: transcribe the **GPU** path (`FRAG_ADJUST`), which is what users
   actually see. The CPU fallback differs in three documented ways — it lacks the
   `clamp(v, 0, 1.5)` between highlights and shadows, uses `max-min` rather than the L2
   norm for `satNow`, and has no skin-tone guard in vibrance.
3. **Verify the port before training.** `test_render.py` asserts neutral parameters are
   exactly the identity edit, `whiteBalanceGains(5500, 0) == (1,1,1)`, `+1 EV` is exactly
   ×2 in linear light, and every parameter receives a finite non-zero gradient.
   > That last assertion earned its place: `tint` was receiving **zero** gradient, because
   > `color.ts` computes `1 + abs(t)*0.25` and torch's `abs()` has subgradient 0 at exactly
   > zero — precisely where training starts (`tanh(0) → 0`). Tint would have silently never
   > learned. Fixed by expanding the branches algebraically.
4. **Train**: L1 between the rendered result and Expert C, plus a small penalty on extreme
   parameter values. Geometric augmentation only — exposure/WB jitter would corrupt the
   supervision signal.
5. **Export & quantise**: ONNX at an opset `onnxruntime-web@^1.27.0` supports, using the
   legacy TorchScript exporter (torch ≥2.6's dynamo exporter emits graphs that trip
   onnxruntime's shape inference during int8 quantisation).

### Trained result

The model has now been trained on an RTX 5090 against **4894 FiveK pairs**
(4405 train / 489 val; 106 of 5000 had no usable Expert-C target). Best of an 8-run
sweep — full curves, figures and a per-parameter breakdown are in
[`training/auto-enhance-cnn/reports/`](../training/auto-enhance-cnn/reports/).

| Metric (489 val images) | Input (no edit) | **Model**    | Reference ceiling |
| ----------------------- | --------------- | ------------ | ----------------- |
| PSNR                    | 19.30 dB        | **23.60 dB** | 29.86 dB          |
| SSIM                    | 0.800           | **0.877**    | 0.921             |
| Delta-E76               | 14.16           | **9.26**     | —                 |
| MAE                     | 0.1043          | **0.0589**   | —                 |

| Artifact               | Size        | Max delta vs PyTorch |
| ---------------------- | ----------- | -------------------- |
| fp32                   | 4.92 MB     | ~1e-08               |
| **fp16 (recommended)** | **2.49 MB** | ~5e-06               |
| int8                   | 1.40 MB     | ~6e-05               |

Deltas are in tanh units, so ×100 for the `-100..100` sliders — int8 drifts ~0.006 slider
units, far below any perceptible threshold.

**Ship fp16, not fp32.** At 4.92 MB the fp32 build is at ~98% of the PRD's ~5MB budget
with no margin, and buys only +0.13 dB over a smaller variant — imperceptible.

Two caveats worth carrying into the integration decision:

- **The model captures ~41% of the achievable gain** (+4.30 dB of a possible +10.56 dB).
  It clearly beats doing nothing, but it is not near the ceiling this renderer can reach.
- **Only exposure (R²=0.58) and tint (R²=0.52) are learned well.** Highlights (0.12),
  whites (0.15), blacks (0.06) and vibrance (0.02) are close to guessing. Some of that is
  genuine degeneracy — many tone-slider combinations render near-identically — but the
  PSNR gap shows it is not only degeneracy.

Given that, the progressive-enhancement UX in §6 matters more, not less: the instant
heuristic stays the baseline, and the CNN refines it.

---

## 5. Runtime Integration Workflow

Everything below is additive — no existing call site changes, per `auto-enhance.ts`'s own design comment.

1. Drop `auto-enhance-cnn.onnx` into `public/models/`; add a row to `public/models/README.md` matching the existing table format (size, purpose, license); add a `MODEL_VERSIONS` entry in `src/features/ai-enhance/api/ai-session.ts` (starting at version `"1"`, same convention as `superres-x4`/`denoise`/`picodet-s`/`u2netp`).
2. Add `computeAutoEnhanceCNN(imageData: ImageData): Promise<Partial<EditSettings> | null>` alongside the existing heuristic in `src/features/ai-enhance/lib/auto-enhance.ts` (or a sibling file in the same feature):
   - Use `aiSessions.loadModel()` / `aiSessions.createTensor()` / `aiSessions.run()` directly — **not** `runTiledImageModel` (that helper is shaped for full image-to-image tiled output like denoise/super-res, not a small regression vector).
   - Preprocess following `ai-mask.ts`'s pattern: fixed-size resize (224×224), CHW float32, whatever mean/std convention the trained model expects (document it inline, the same way `ai-mask.ts` documents its detector vs. segmenter normalization difference).
   - Postprocess: inverse-scale the raw output vector using each field's `min`/`max` from `LIGHT_PARAMS`/`COLOR_PARAMS` (`entities/adjustment/model/defaults.ts`), then clamp with the same bounds the heuristic already respects.
   - Gate on model availability the same way denoise/super-res do (`ModelMissingError`-style probe) — if the `.onnx` isn't deployed, this function resolves to `null` and callers keep using the heuristic only. Zero regression risk; matches the current 🟡/🧩 status exactly until the model ships.
3. No changes needed to `EditSettings`, `LightPanel.tsx`, or the render/shader pipeline — the CNN produces the same shape of values the heuristic already does.

---

## 6. UX: Progressive Enhancement

Per `IMPLEMENTATION_STATUS.md` §4.2's own explicit recommendation — **not a new design decision, just implementing what the docs already call for**:

> "Auto-enhance CNN: run asynchronously after the instant heuristic and morph values when it lands."

Concretely, in `LightPanel.handleAuto` (`src/widgets/adjustment-panel/ui/panels/LightPanel.tsx`):

1. Keep applying `computeAutoEnhance`/`estimateAutoWB` immediately, exactly as today (unchanged) — the one-click action still feels instant.
2. In the background, call `computeAutoEnhanceCNN`, surfaced through the existing status-bar operation pattern (`status.startOperation`/`completeOperation`, the same one `ai-mask.ts` and the enhance dialog already use) so it's visible but non-blocking.
3. On resolve (if not `null`), tween the affected slider values from the heuristic result to the CNN result over ~300–500ms rather than snapping — avoids a jarring jump mid-edit.
4. Commit a single follow-up history entry (e.g. `"AI Refine"`) once the tween settles, on top of the existing `"Auto Enhance"` entry — keeps the undo stack from being spammed with the transition's intermediate frames.
5. If the model errors or `null`s out, silently keep the heuristic result — no toast, no visible failure (mirrors "graceful/heuristic fallback stays" language from the audit).

---

## 7. Testing & Rollout

- Extend the existing `auto-enhance` unit-test suite (`src/features/ai-enhance/lib/__tests__/auto-enhance.test.ts`, part of the 177 tests noted in `IMPLEMENTATION_STATUS.md`'s NFR audit) with a mocked-ORT-session path for `computeAutoEnhanceCNN`, following the same bounds-checking style already used for the heuristic (values stay within each field's slider range).
- Add a small golden-image regression check: a handful of representative photos with known-good expected output ranges, to catch silent model/preprocessing regressions on re-export or requantization.
- Add a perf assertion that inference stays non-blocking (leverages the existing `ort.env.wasm.proxy = true` worker-proxy mode — no new threading code needed).
- Rollout: ship the model file gated behind the existing probe-and-fallback pattern, so it can be deployed independently of a code release (same operational pattern as `denoise.onnx`/`superres-x4.onnx` today) and rolled back instantly by removing the file / bumping `MODEL_VERSIONS` without a code change.
