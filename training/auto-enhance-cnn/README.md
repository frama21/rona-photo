# Auto-Enhance CNN — training framework

Trains the CNN behind the Light panel's **Auto** button (FR-AI-001). The exported model ships as
`src/core/ai/models/auto-enhance-cnn.onnx` (fp16, ≈2.5 MB). In the app, Auto blends each parameter as
`heuristic + CNN_TRUST × (cnn − heuristic)` (`src/core/ai/helpers/auto-enhance-cnn.helpers.ts`), applies only
the Light sliders plus Vibrance and Saturation (never white balance), and commits one undo step.

**Status (round 3, Sep 2026):** the model currently shipped is still `runs/r2_big` (the round-2 sweep winner, Aug 2026). This
round fixed the training pipeline itself — input decode that matches the app, the Auto-scope
parameter mask, input augmentation, a statistics branch, a held-out test split, blend-aware
evaluation and a controlled sweep runner. Everything is tested on CPU with synthetic data; **no new
model has been trained yet** (no GPU/FiveK in that session). See
[`EVALUATION_AND_IMPROVEMENTS.md`](EVALUATION_AND_IMPROVEMENTS.md) §Round 3 for the findings and
the pass/fail criteria for the next GPU run, and the [runbook](#runbook-the-next-training-run) below.

This directory is **standalone**. It sits outside `src/` on purpose: it is not part of
the Vite build, is not covered by the import-boundary lint rules, and is not in
`tsconfig`. Nothing in the web app imports from here — the only thing that crosses over
is the exported `.onnx` file and the parameter ranges in `param_spec.json`.

---

## What it does

```
                  ┌─ MobileNetV3-Small ─ avg+max pool ─┐
photo (app decode)┤                                    ├─ head ─► 10 params ─► renderer ─► L1 + ΔE
 + input jitter   └─ soft histograms + moments ────────┘   (temp/tint masked to 0)  │     vs expert
                        ▲                                                            │
                        └──────────────────────── backprop ──────────────────────────┘
```

- **Input** is the DNG decoded the way the app decodes it (LibRaw auto-bright on,
  `prepare_data.py --input-render app`), then randomly re-exposed (±1 EV), re-toned and
  re-saturated during training (`augment.py`). The target — the expert's image — is never
  touched, so the jitter just creates more "this photo needs this correction" examples.
- **Outputs** keep the 10-value ONNX layout the app decodes, but only the app's Auto scope
  (Light + Vibrance + Saturation) is trained; temp/tint are forced to exactly 0.

The key idea: `rona_render.py` is a faithful PyTorch transcription of the **actual
fragment shader the app runs** (the ADJUST pass in `src/core/render/constants/shaders.constants.ts`), including
the clamp the default HSL-mixer pass applies before vibrance (added in round 3).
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

| File              | Purpose                                                                                  |
| ----------------- | ---------------------------------------------------------------------------------------- |
| `rona_render.py`  | Differentiable port of the app's Light + Color pass. **The load-bearing file.**          |
| `model.py`        | The CNN (+ statistics branch, parameter mask), `PARAM_SPEC` tanh → app units             |
| `augment.py`      | Photometric input augmentation (exposure / tone / saturation), input only                |
| `dataset.py`      | Cached pairs, multi-expert keys, `cache_meta.json`, train/val/test split                 |
| `prepare_data.py` | Downloads FiveK + builds the cache (`--input-render app\|flat`, `--experts`)             |
| `train.py`        | Training: EMA, discriminative LR, freeze warm start, ΔE selection, `--init` fine-tuning  |
| `heuristic.py`    | Python port of the app's instant Auto heuristic (verified identical to the TypeScript)   |
| `evaluate.py`     | Test-split report: image + parameter metrics, heuristic/CNN/blend, recommended CNN_TRUST |
| `sweep.py`        | One-variable-at-a-time ablation runner over seeds (`sweep_config.json`)                  |
| `export_onnx.py`  | ONNX export, parity + app-contract check, fp16/int8                                      |
| `metrics.py`      | PSNR / SSIM / ΔE76 / ΔE2000 / R², reference-parameter recovery                           |
| `test_render.py`  | Correctness checks on the renderer port                                                  |
| `test_dataset.py` | Multi-expert key handling and the train/val split                                        |
| `test_augment.py` | Augmentation validity, 3-way split, mask/histogram, heuristic and blend                  |
| `smoke_test.py`   | Full pipeline on synthetic data — **no dataset needed**                                  |

See [`EVALUATION_AND_IMPROVEMENTS.md`](EVALUATION_AND_IMPROVEMENTS.md) for
the full analysis of the first trained model — what's wrong, why, and what changed here
as a result — plus the operational retrospective from actually running this on rented
GPU hardware.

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
python test_render.py    # property checks on the math port (incl. the HSL-pass clamp)
python test_dataset.py   # multi-expert stem/key handling, train/val leakage guard
python test_augment.py   # augmentation validity, 3-way split, mask, heuristic port, blend
python smoke_test.py     # train -> evaluate -> sweep (dry) -> export, synthetic data, offline
```

`test_render.py` asserts, among others: neutral parameters are exactly the identity edit,
`whiteBalanceGains(5500, 0) == (1,1,1)`, `+1 EV` is exactly ×2 in linear light, and every
one of the 10 parameters receives a finite non-zero gradient.

> That last check is not ceremonial — it caught a real bug. `tint` was receiving zero
> gradient because `conversions.helpers.ts` (in `src/core/color/helpers/`) computes `1 + abs(t)*0.25`, and torch's `abs()` has
> subgradient 0 at exactly zero, which is precisely where training starts (`tanh(0) → 0`).
> `tint` would have silently never learned. See the comment in `white_balance_gains`.

## Runbook: the next training run

Every step below is scripted; the numbers to beat and the pass/fail criteria are in
`EVALUATION_AND_IMPROVEMENTS.md` §R3.5.

```bash
# 0. pre-flight on the rented box (30 s; §8.3 lost hours to skipping this)
nvidia-smi && curl -sI https://data.csail.mit.edu/graphics/fivek/ | head -1
python test_render.py && python test_dataset.py && python test_augment.py && python smoke_test.py

# 1. dataset: the app's decode, all five experts (~5x the supervision of Expert C alone)
python prepare_data.py --root ~/rona-autoenhance/data --stage all --input-render app --experts A,B,C,D,E
#    persist ~/rona-autoenhance/data/cache somewhere durable before releasing the box (§8.2)

# 2. pretrain on every expert, then fine-tune on Expert C (the target the app ships)
python train.py --data ~/rona-autoenhance/data/cache --experts A,B,C,D,E --out runs/r3_pre
python train.py --data ~/rona-autoenhance/data/cache --experts C --init runs/r3_pre/best.pt \
                --lr 3e-4 --freeze-epochs 0 --warmup-epochs 0 --out runs/r3_ft

# 3. controlled ablation of the round-3 changes (baseline + one change each, 3 seeds)
python sweep.py --data ~/rona-autoenhance/data/cache --out runs/sweep --seeds 0,1,2

# 4. evaluate the chosen run on the held-out test split (Expert C)
python evaluate.py --ckpt runs/r3_ft/best.pt --data ~/rona-autoenhance/data/cache --out reports/r3

# 5. export (fp16 is what ships; the script refuses a broken contract and warns on int8)
python export_onnx.py --ckpt runs/r3_ft/best.pt --out models/
```

**Shipping a new checkpoint into the app** (only if it passes §R3.5):

1. copy `models/auto-enhance-cnn.fp16.onnx` to `src/core/ai/models/auto-enhance-cnn.onnx`;
2. run `bun run models:manifest` in the app repo — it rewrites the size / SHA-256 in
   `src/core/ai/model-manifest.data.json` and bumps the version; devices then download the new file once;
3. copy the report's recommended `CNN_TRUST` (§1a) into `src/core/ai/constants/auto-enhance-cnn.constants.ts`;
4. commit `runs/<run>/best.pt` + `history.json` + `config.json` + `split.json` (reproducibility).

Useful knobs: `--device cpu` works (the model is small); `--vram-gb 12` caps a shared GPU;
`--params all` / `--input-render flat` / `--aug-ev 0 ...` reproduce the pre-round-3 recipe.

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

| Artifact                       | Size    | Max delta vs PyTorch                               |
| ------------------------------ | ------- | -------------------------------------------------- |
| `auto-enhance-cnn.onnx` (fp32) | 4.92 MB | ~1e-08                                             |
| `auto-enhance-cnn.fp16.onnx`   | 2.49 MB | ~5e-06                                             |
| `auto-enhance-cnn.int8.onnx`   | 1.40 MB | ~6e-05 (round 1) — **0.69 re-measured in round 3** |

Deltas are in tanh units — multiply by 100 for the `-100..100` sliders. fp16 is harmless
(~3e-03 in round 3, ≈0.3 slider units). **int8 is not**: re-exporting `r2_big` with
onnxruntime 1.30 drifted up to 0.69 (≈69 slider units) on random inputs, and
`export_onnx.py` now warns on it. Ship fp16.

> **Ship fp16 — not fp32, and not int8 (see above).** At 4.92 MB the fp32 build sits at ~98% of the PRD's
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

- **Trained on a different input than the app gives it** (found in round 3): `r2_big` saw
  `no_auto_bright` renders, the app shows it LibRaw's auto-bright decode — up to 1.6 EV brighter
  on 6 of 11 test RAWs (4.6 EV on a dark scene), identical on frames that already clip. It was also trained to predict temp/tint the app now never applies.

These numbers describe the model checkpointed in `runs/r2_big/` — trained _before_ the
fixes in [`EVALUATION_AND_IMPROVEMENTS.md`](EVALUATION_AND_IMPROVEMENTS.md)
(the `param_penalty` shrinkage bug in particular is a well-evidenced, plausible
contributor to several of the low R² figures above). Those fixes are implemented and
tested here but **not yet re-validated by a fresh training run** — that needs GPU time
this session didn't have when they were made. Re-run `train.py` + `evaluate.py` and
diff against this table before assuming they helped.

---

## Wiring the result into the app

Shipped, and what the app does with it:

- `.onnx` lives at `src/core/ai/models/auto-enhance-cnn.onnx` (the fp16 export), verified against
  its SHA-256 in `src/core/ai/model-manifest.data.json` before use.
- `computeAutoEnhanceCNN()` in `src/core/ai/services/auto-enhance-cnn.service.ts` runs inference via
  `aiSessions` directly, gated by `isModelAvailable` so a missing model degrades to the heuristic.
- Preprocessing: the unedited edit bitmap (the LibRaw decode for RAWs), sampled at 256 px
  and resized to 224×224 CHW in `[0,1]`; ImageNet normalisation is inside the graph.
- Postprocessing (`decodeAutoEnhanceCNNOutput`) mirrors `PARAM_SPEC` and clamps to slider
  ranges.
- `LightPanel`'s Auto computes the heuristic, awaits the CNN (4 s timeout), blends them per
  parameter with `CNN_TRUST`, keeps only Light + Vibrance + Saturation, snaps to slider steps,
  glides the sliders there and commits **one** "Auto Enhance" history entry.

A retrained model with the same I/O contract (input `image` 1×3×224×224, output `params`
N×10 in `PARAM_ORDER`) needs no TypeScript change beyond the file, its manifest entry and
the `CNN_TRUST` weights its report recommends.
