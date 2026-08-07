# Auto-Enhance CNN — training framework

Trains the ~5MB CNN described in [`docs/AUTO_ENHANCE_CNN_PROPOSAL.md`](../../docs/AUTO_ENHANCE_CNN_PROPOSAL.md),
which closes **FR-AI-001** (Auto-Enhance) and **FR-AI-003** (Auto White Balance) —
both currently 🟡 heuristic-only in `docs/IMPLEMENTATION_STATUS.md`.

This directory is **standalone**. It sits outside `src/` on purpose: it is not part of
the Vite build, is not covered by the FSD import-boundary ESLint rules, and is not in
`tsconfig`. Nothing in the web app imports from here — the only thing that crosses over
is the exported `.onnx` file and the parameter ranges in `param_spec.json`.

---

## What it does

```
photo ──► MobileNetV3-Small ──► 10 params ──► differentiable renderer ──► L1 vs Expert C
             (the model)                        (lumen_render.py)              │
                  ▲                                                            │
                  └──────────────────── backprop ──────────────────────────────┘
```

The key idea: `lumen_render.py` is a faithful PyTorch transcription of the **actual
fragment shader the app runs** (`FRAG_ADJUST`, `src/features/image-processing/lib/engine/shaders.ts`).
Every operation in that shader is elementwise and differentiable, so the CNN can be
trained end-to-end _through_ the renderer.

This replaces the two-stage "fit labels offline, then regress to them" approach in §4 of
the proposal. It is strictly better: no ~5000 per-image optimisations, and — because the
model is optimised against the exact transform its predictions will drive at inference —
**no train/serve skew**.

The 10 predicted parameters, in ONNX output order:

```
exposure  contrast  highlights  shadows  whites  blacks  vibrance  saturation  temp  tint
```

---

## Files

| File              | Purpose                                                                         |
| ----------------- | ------------------------------------------------------------------------------- |
| `lumen_render.py` | Differentiable port of the app's Light + Color pass. **The load-bearing file.** |
| `model.py`        | The CNN, plus `PARAM_SPEC` mapping tanh outputs → app units                     |
| `dataset.py`      | Loads cached (input, Expert-C) pairs                                            |
| `prepare_data.py` | Downloads FiveK + builds the training cache                                     |
| `train.py`        | End-to-end training loop                                                        |
| `export_onnx.py`  | ONNX export, parity check, fp16/int8 quantisation                               |
| `metrics.py`      | PSNR / SSIM / Delta-E / R², and reference-parameter recovery                    |
| `evaluate.py`     | Full evaluation → `report.md` + `report.html` + `report.pdf` + `metrics.json`   |
| `test_render.py`  | Correctness checks on the renderer port                                         |
| `smoke_test.py`   | Full pipeline test on synthetic data — **no dataset needed**                    |

---

## Setup

```bash
python3 -m venv .venv && source .venv/bin/activate

# GPU (Blackwell / RTX 50xx needs cu128 — cu121 will NOT work, sm_120 is unsupported)
pip install torch torchvision --index-url https://download.pytorch.org/whl/cu128
# ...or CPU
pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu

pip install -r requirements.txt
```

## Verify before training

Always run these first. A silent divergence in the renderer would train the model
against a transform the app does not actually perform.

```bash
python test_render.py    # 13 property checks on the math port
python smoke_test.py     # trains + exports on synthetic data, offline
```

`test_render.py` asserts, among others: neutral parameters are exactly the identity edit,
`whiteBalanceGains(5500, 0) == (1,1,1)`, `+1 EV` is exactly ×2 in linear light, and every
one of the 10 parameters receives a finite non-zero gradient.

> That last check is not ceremonial — it caught a real bug. `tint` was receiving zero
> gradient because `color.ts` computes `1 + abs(t)*0.25`, and torch's `abs()` has
> subgradient 0 at exactly zero, which is precisely where training starts (`tanh(0) → 0`).
> `tint` would have silently never learned. See the comment in `white_balance_gains`.

## Train

```bash
# 1. dataset (~50.8GB raw tar + Expert-C targets; writes a ~3GB cache, then
#    deletes the sources unless --keep-intermediates)
python prepare_data.py --root ~/lumen-autoenhance/data --stage all

# 2. train
python train.py --data ~/lumen-autoenhance/data/cache --out runs/v1

#    uses the whole GPU by default; on a *shared* card you can cap the allocator:
python train.py --data ... --out runs/v1 --vram-gb 12
#    CPU works fine too — the model is small:
python train.py --data ... --out runs/v1 --device cpu

# 3. export
python export_onnx.py --ckpt runs/v1/best.pt --out models/

# 4. evaluate → report.md / report.html / report.pdf / metrics.json + figures/
python evaluate.py --ckpt runs/v1/best.pt --data ~/lumen-autoenhance/data/cache --out reports/
```

Use `--limit N` on `prepare_data.py` to build a smaller subset first.

---

## Evaluation & metrics

`evaluate.py` produces the same report in three formats (Markdown, self-contained HTML,
PDF) plus a machine-readable `metrics.json` and standalone PNGs under `figures/`.

**This is a multi-output regression model**, and the report is explicit about what that
means for metric choice:

| Native to the task                          | Derived (clearly labelled in the report)        |
| ------------------------------------------- | ----------------------------------------------- |
| PSNR, SSIM, Delta-E76 on the rendered image | Confusion matrix (direction of change, 3-class) |
| MAE, MSE, RMSE, R², bias per parameter      | ROC curve + AUC on yes/no decisions             |
| Learning curves, training log               | Accuracy, precision, recall, F1                 |
| Residual plots, predicted-vs-reference      |                                                 |

Accuracy / precision / recall / F1 / confusion matrix / ROC-AUC are _classification_
metrics with no native meaning for continuous slider output. They are still generated —
but only over an explicitly defined binarisation (direction-of-change with a dead-band, and
the yes/no questions in `BINARY_TASKS`), and the report says so at the point of use rather
than presenting them as if they measured the model directly.

**What "reference" means.** FiveK ships the expert's _image_, never their slider values, so
there is no ground-truth parameter vector. `fit_reference_params` recovers one per image by
optimising parameters through the same differentiable renderer until the render best matches
Expert C. That is the **ceiling this transform can reach**, so parameter metrics measure the
model against an achievable target rather than an imaginary one — and anything the renderer
physically cannot express counts as irreducible error for both sides.

Image metrics are always reported against two baselines: the **unedited input** (what you
get by doing nothing — the model must beat this) and the **reference ceiling**.

---

## Results (actual trained model)

Trained on an RTX 5090 against **4894 FiveK pairs** (4405 train / 489 val). Of 5000
images, 106 had no usable Expert-C target (missing upstream, or an input/target aspect
ratio mismatch) — those are skipped and reported, never silently dropped.

Best of an 8-run sweep (`runs/*/history.json` has every curve):

| Run        | best val L1 | peak epoch | notes                       |
| ---------- | ----------- | ---------- | --------------------------- |
| **r2_big** | **0.05901** | 49         | head 512, wd 3e-4 — shipped |
| nocrop     | 0.05964     | 63         | round-1 winner              |
| base       | 0.06012     | 66         | + crop aug                  |
| r2_wd      | 0.06023     | 62         | wd 1e-3                     |
| r2_short   | 0.06058     | 37         |                             |
| bighead    | 0.06060     | 61         |                             |
| hilr       | 0.06118     | 103        | lr 1e-3                     |
| r2_lowlr   | 0.06292     | 70         | lr 1e-4                     |

Validation performance of the shipped model, on 489 held-out images:

| Metric    | Input (no edit) | **Model**    | Reference ceiling |
| --------- | --------------- | ------------ | ----------------- |
| PSNR      | 19.30 dB        | **23.60 dB** | 29.86 dB          |
| SSIM      | 0.800           | **0.877**    | 0.921             |
| Delta-E76 | 14.16           | **9.26**     | —                 |
| MAE       | 0.1043          | **0.0589**   | —                 |

**+4.30 dB over doing nothing, which is 40.7% of the +10.56 dB the renderer can reach.**
Real headroom remains — see "Known limitations".

### Exported sizes

| Artifact                       | Size    | Max delta vs PyTorch |
| ------------------------------ | ------- | -------------------- |
| `auto-enhance-cnn.onnx` (fp32) | 4.92 MB | ~1e-08               |
| `auto-enhance-cnn.fp16.onnx`   | 2.49 MB | ~5e-06               |
| `auto-enhance-cnn.int8.onnx`   | 1.40 MB | ~6e-05               |

Deltas are in tanh units — multiply by 100 for the `-100..100` sliders, so even int8
drifts ~0.006 slider units. Quantisation is not a quality concern here.

> **Ship fp16 or int8, not fp32.** At 4.92 MB the fp32 build sits at ~98% of the PRD's
> ~5MB budget for FR-AI-001, leaving no margin. It only buys +0.13 dB over the smaller
> round-1 model (4.32 MB) — imperceptible, well under the ~1 dB noticeable threshold.
> fp16 at 2.49 MB is the sensible default.

## Known limitations

- **The model captures ~41% of achievable gain.** The ceiling (29.86 dB) is what the
  renderer reaches with per-image optimised parameters; the CNN reaches 23.60 dB. This
  is a genuine gap, not just metric noise.
- **Fine tone controls are barely learned.** R² is 0.58 for exposure and 0.52 for tint,
  but 0.12 for highlights, 0.15 for whites, 0.06 for blacks and 0.02 for vibrance. Part
  of that is real degeneracy — many (highlights, whites, blacks) combinations produce
  near-identical images, so the reference is one arbitrary point among equivalents — but
  the PSNR gap shows it is not _only_ degeneracy.
- **Crop augmentation did not help.** The `nocrop` ablation beat `base`. The gap is 0.8%
  relative on single seeds, so the honest reading is "no evidence it helps", not "it
  hurts". `--crop-min 1.0` (off) is what shipped.
- **Single seed per config.** Differences below ~2% between runs are not strongly
  distinguishable; treat the sweep ranking as indicative, not definitive.

---

## Wiring the result into the app

1. Copy the chosen `.onnx` into `public/models/`, add a row to `public/models/README.md`,
   and add a `MODEL_VERSIONS` entry in `src/features/ai-enhance/api/ai-session.ts`.
2. Add `computeAutoEnhanceCNN()` next to the existing heuristic in
   `src/features/ai-enhance/lib/auto-enhance.ts`, using `aiSessions.loadModel` /
   `createTensor` / `run` directly — **not** `runTiledImageModel`, which is shaped for
   image-to-image output, not a 10-value regression.
3. Preprocess: resize to 224×224, CHW, values in `[0,1]`. **Do not** apply ImageNet
   normalisation — it is baked into the graph so the constants live in exactly one place.
4. Postprocess: inverse-scale using `models/param_spec.json`, which `export_onnx.py` writes
   alongside the model.
5. Keep the existing heuristic as the fallback when the model file is absent, matching the
   `ModelMissingError` pattern that denoise/super-res already use.

See §5 and §6 of the proposal for the full integration and the progressive-enhancement UX
(apply the instant heuristic first, then morph to the CNN result when it lands).
