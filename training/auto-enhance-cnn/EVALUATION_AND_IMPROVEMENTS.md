# Auto-Enhance CNN — Evaluation Analysis & Framework Improvements

**Date:** August 2026
**Scope:** Deep-dive on the first trained model (`runs/r2_big/`, evaluated in
[`reports/report.md`](reports/report.md)) — what the numbers actually show, why, what
changed in this codebase as a result, and what the _process_ of building this on rented
GPU hardware taught that the report alone doesn't capture.

> **Round 3 (September 2026) is at the end of this file** — it found problems this analysis
> missed (input-domain skew, scope mismatch, evaluation leakage) and changed the pipeline
> accordingly. Sections 1-8 are kept as the August record.

**Status of the fixes below:** implemented and tested (`test_render.py`, `test_dataset.py`,
`smoke_test.py` all pass), **not yet validated by a fresh training run**. This session had
no GPU provisioned when they were made. Section 5 says explicitly what a re-run needs to
confirm before trusting any of this as more than a well-reasoned hypothesis.

---

## 1. What the report actually shows

From [`reports/report.md`](reports/report.md), 489 validation images:

| Metric    | Input (no edit) | Model    | Reference ceiling |
| --------- | --------------- | -------- | ----------------- |
| PSNR      | 19.30 dB        | 23.60 dB | 29.86 dB          |
| SSIM      | 0.800           | 0.877    | 0.921             |
| Delta-E76 | 14.16           | 9.26     | —                 |

The model closes **41%** of the gap between doing nothing and the renderer's ceiling
(+4.30 dB of +10.56 dB available). That's a real, working result — and also clearly not
the whole story, because the _per-parameter_ breakdown is uneven in a way that has a
specific, findable cause:

| Parameter  | R²    | Residual pattern (see `reports/figures/residuals.png`) |
| ---------- | ----- | ------------------------------------------------------ |
| exposure   | 0.578 | Tight scatter around zero, no trend                    |
| tint       | 0.515 | Tight scatter around zero, no trend                    |
| shadows    | 0.281 | Mild negative slope                                    |
| contrast   | 0.255 | Negative slope                                         |
| highlights | 0.123 | Strong negative slope                                  |
| saturation | 0.126 | Strong negative slope                                  |
| whites     | 0.149 | Strong negative slope                                  |
| blacks     | 0.056 | Strong negative slope (steepest)                       |
| temp       | 0.045 | Strong negative slope                                  |
| vibrance   | 0.017 | Strong negative slope                                  |

Only exposure and tint learned cleanly. Every other parameter's residual plot
(`pred − reference` vs. `reference`) shows the same shape: near zero for small
corrections, then a growing negative trend as the reference value grows in either
direction. That shape is not random error — it's the textbook signature of **regression
toward the mean**: the model's predictions have far less spread than the targets, as if
it's hedging toward "do nothing" for anything it isn't confident about.

`reports/figures/pred_vs_reference.png` shows this even more directly: for blacks,
vibrance, and saturation, predictions cluster in a narrow band regardless of what the
reference actually needed.

## 2. Root cause: `param_penalty` was fighting the model, not helping it

`train.py`'s loss was:

```python
loss = l1 + param_penalty * raw.pow(2).mean()
```

`raw` is the model's output **after** `tanh` (bounded to `[-1, 1]`) — this is a blanket L2
pull toward zero on _every_ one of the 10 tanh outputs, on _every_ training step,
regardless of what that image actually needed. The comment above it said "discourages
extreme slider values that look alarming in the UI" — a reasonable-sounding goal, but the
implementation punishes _confidence_, not _extremity_: a correct, large correction is
penalised exactly as much as an incorrect one.

This directly explains the shrinkage pattern, and it explains _which_ parameters were hit
hardest. `apply_light_color` (`lumen_render.py`) computes tone weights from luma via
overlapping `smoothstep` windows:

```
highlights: smoothstep(0.45, 0.95, luma)
shadows:    1 - smoothstep(0.05, 0.55, luma)
whites:     smoothstep(0.65, 1.00, luma)
blacks:     1 - smoothstep(0.00, 0.35, luma)
```

These ranges overlap each other and overlap what `contrast` already does to the same
midtones. Moving `blacks` alone, holding everything else fixed, has a _smaller_ marginal
effect on the final pixels than moving `exposure` alone — so its natural gradient from the
L1 pixel loss is weaker to begin with. Put a constant shrink-to-zero force on top of an
already-weak gradient, and the shrink force wins more often. That is exactly the ranking
in the table above: exposure and tint (the two parameters with the least overlap and the
clearest independent pixel effect) learned fine; the five tone-zone parameters with the
most overlapping effect were suppressed hardest.

**This is well-reasoned, not proven.** The one piece of existing sweep evidence
(`bighead`, round 1, `param_penalty=0`, val_l1 0.06060 — not better than `base`'s 0.06012
with the penalty on) doesn't confirm it, but `bighead` also changed `head_dim` at the same
time, so it isn't a clean test of the penalty alone. **No run in this project's sweep ever
isolated `param_penalty` as the only changed variable** — see §4.

### The fix (`train.py`)

Replaced the blanket penalty with a soft saturation guard that is exactly zero for the
vast majority of training and only fires once a tanh output actually approaches ±1:

```python
SAT_MARGIN = 0.95
over = (raw.abs() - SAT_MARGIN).clamp_min(0.0)
loss = l1 + param_penalty * over.pow(2).mean()
```

This still protects against the real failure mode worth guarding against (tanh saturation
→ vanishing gradient at the extremes), but it no longer competes with the pixel-loss
gradient for every image, every step. Default `--param-penalty` raised from `1e-3` to
`1e-2` to compensate — the new term is zero almost all the time, so the old coefficient
would have had almost no effect at all under the new formula.

Also added `--patience` (default 25 epochs, 0 disables) — see §3 for why.

## 3. A separate finding: every run wasted most of its epoch budget

`reports/figures/learning_curves.png` (and the full 100-epoch log in `reports/report.md`
§13): val L1 hits ~0.060 by epoch 20 and never meaningfully improves again through epoch
100, while train L1 keeps falling (0.038 → 0.031) — the gap between them only widens. This
is textbook overfitting on a dataset this size (4405 train images), and it isn't specific
to this one run: every run in both sweep rounds (`runs/*/history.json`) shows the same
shape, peaking between epoch 37 and 103 and then plateauing or degrading for the rest of
its budget. `best.pt` was always correctly checkpointed at the actual best epoch — no run
shipped an overfit model — but real GPU time was spent past the point of any signal.

**Fix:** early stopping in `train.py` (`--patience`, default 25). Every sweep run's own
data justifies that default; it isn't a guess.

## 4. A separate finding: the sweep never isolated a single variable

The two-round, 8-run sweep this session ran was **not** a controlled ablation. Round 1's
`bighead` changed `head_dim` (256→512) _and_ `param_penalty` (1e-3→0) in the same run —
so its result cannot say anything about either change individually. Round 2 mostly varied
learning rate and weight decay, again in combinations, never re-testing `param_penalty=0`
alone against an otherwise-identical baseline.

This isn't a criticism of the outcome (the winner, `r2_big`, is still the best real result
this project has), but the _methodology_ means the sweep table in `README.md` should be
read as "the best of what was tried," not as "properly attributed gains from each
change." No script encodes the sweep either — it was ad hoc bash run directly on the
rented servers and only survives as prose in the session history, which means it can't be
re-run or audited. That gap is real and is called out here rather than quietly left as an
undocumented one-off.

**Recommendation, not yet implemented:** a proper one-variable-at-a-time ablation script
(fixed baseline + N single-change runs), checked into this directory, before the next
round of hyperparameter search. This document does not add one — writing an ablation
runner that has never been executed would just be more unverified scope on top of
already-unverified fixes.

## 5. What needs a GPU to actually confirm

None of the fixes above have been validated by re-training — this session had no GPU
provisioned when they were made (the rented instance was released after producing
`r2_big`). What's been checked **without** a GPU:

- `test_render.py` (13 checks) and `test_dataset.py` (15 checks, new) still pass.
- `smoke_test.py` — the full train → export → evaluate pipeline — still runs end-to-end on
  synthetic data, on CPU, with the new `train.py`/`metrics.py`/`evaluate.py` code paths
  exercised (including the new §5 identifiability section — see below).
- `evaluate.py`'s new reference-fit-loss and identifiability diagnostics were run
  standalone against the actual `r2_big` checkpoint's _architecture_ (not retrained) to
  confirm the reporting code produces sane, correctly-tabulated numbers.

**What a real re-run needs to check:**

1. Does `reports/figures/residuals.png` actually flatten out for blacks/vibrance/whites
   with the new `param_penalty`, or was the shrinkage hypothesis in §2 wrong (or only part
   of the story)? This is the single most important thing to re-check.
2. Does early stopping actually trigger, and near which epoch, on the real 4894-image
   dataset (not the 40-image synthetic toy set used here)?
3. Run `evaluate.py`'s identifiability check (§6 below) on the real validation set with a
   real trained model. The toy-data numbers in this session's local testing are not
   meaningful (R² on 4 near-random validation points is noise) — they only proved the
   _code path_ works, not what real identifiability looks like for this renderer.

## 6. New diagnostic: is low R² the model's fault, or the metric's?

`metrics.py`'s `fit_reference_params` recovers a "reference" parameter vector by
optimising pixel loss directly — there's no ground-truth parameter vector in FiveK, only
the expert's _image_. That optimisation is non-convex: the tone zones described in §2
overlap, so many different parameter combinations can render two images that are
pixel-near-identical. Two independent fits of the _same_ image, started from different
points, can land on different "reference" parameters while achieving similar pixel loss —
which means the "reference" used for §2's R²/MAE table might itself not be a stable
target for some parameters, independent of anything the model does.

Added to `evaluate.py` (report §5, "Reference stability"):

- **Fit convergence.** `fit_reference_params` now returns its own final pixel loss, and
  the report shows its mean and 90th percentile — low and tight means the "ceiling" the
  model is being measured against is trustworthy; a high tail means some per-image
  ceilings are themselves unreliable.
- **Identifiability check.** A configurable number of validation images (`--identifiability-n`,
  default 40) are fit **twice** — once from zero-init (the primary reference, unchanged),
  once from a random init — and the report shows, per parameter, how far apart the two
  answers land relative to that parameter's overall spread (`ref σ`). A parameter where
  two independent, equally-valid fits routinely disagree by a large fraction of its whole
  observed range is a parameter where "the model didn't match the reference" is a
  question the metric can't actually answer cleanly — the reference itself moved.

Also bumped `fit_reference_params`'s default steps (300→400) and added a cosine LR decay
inside the fit (was a flat `lr=0.05` for all 300 steps) — the flat-LR fit was still visibly
oscillating late in some images, which would have widened the ceiling gap in §1 for
reasons having nothing to do with the model.

## 7. Training data only ever used 1 of 5 available experts

FiveK ships five independent experts' retouching of every photo (A–E); every run this
project has trained used only Expert C. That's the field-standard choice for comparability
with published work, and remains the default — but it also means 80% of the labelled
supervision FiveK actually provides was never used.

`prepare_data.py` now supports `--experts A,C,D` (any subset, any order) to cache more than
one, and `dataset.py` handles the resulting keys losslessly:

- A plain `{stem}` key means Expert C, `{stem}_in.png` / `{stem}_gt.png` — **byte-for-byte
  what every prior run of this project already produced**. `test_dataset.py` asserts this
  explicitly (single-expert cache round-trips through `discover_stems` as bare strings,
  no behavioural change).
- `{stem}::{expert}` keys point at `{stem}_gt_{expert}.png` for any additional expert.
- `split_stems` groups by the **base image**, not the key, so every expert's version of the
  same source photo lands in the same train/val split — without this, the model could see
  Expert A's edit of a photo in training and Expert C's edit of the _same_ photo in
  validation, and "generalising" would partly just be memorisation. `test_dataset.py`
  asserts train/val base-image sets are disjoint under a synthetic multi-expert cache.

**Not yet done:** actually fetching additional experts and re-training on the combined
set. This requires re-running the ~50-minute-per-expert download-and-cache pipeline
(§8.4) on a GPU box, which this session doesn't currently have provisioned. The capability
is implemented and tested; using it is a recommended next step, not a result to report yet.

---

## 8. Operational retrospective: what building this on rented hardware actually taught

The report only shows the final run. The process of getting there surfaced things worth
recording that a static report never would.

### 8.1 Two real bugs were caught by tests, not by inspection

- **`tint` had zero gradient** (`lumen_render.py`, now documented in `test_render.py`).
  `color.ts`'s tint formula computes `1 + abs(t) * 0.25`; PyTorch's `abs()` has subgradient
  0 at exactly `t=0` — which is precisely where training starts, since a zero-initialised
  final layer means `tanh(0) = 0`. Without the "every parameter gets a finite non-zero
  gradient" check in `test_render.py`, `tint` would have silently never learned, and
  nothing about the training curves alone would have pointed at _why_ — it would have just
  looked like a middling R² and no more suspicious than blacks or vibrance's. It was
  caught before any real training ran, precisely because the test checked gradients
  directly rather than trusting that a reasonable-looking loss curve meant every parameter
  was actually receiving signal.
- **`libgomp: Thread creation failed`** on the first real cache-build attempt. `rawpy` is
  built with OpenMP, which defaults to one thread _per core_; with 32+ worker processes on
  a many-core rented box, that's 32 × (core count) threads, which exhausted the OS thread
  limit. Fixed by pinning `OMP_NUM_THREADS=1` (each worker only decodes one image at a
  time — per-worker OpenMP parallelism bought nothing anyway) and switching
  `ProcessPoolExecutor` from the default `fork` start method to `forkserver` (`rawpy`
  itself warns that `fork` + OpenMP can deadlock). Both fixes are in `prepare_data.py`
  today; this would silently cap or crash cache-building on any future high-core-count
  box without them.

### 8.2 The data pipeline, not the GPU, was the actual bottleneck

Across every server used this session, the overwhelming majority of wall-clock time was
**downloading**, not training: the 50.8 GB raw tar, then up to 150 GB of Expert-C TIFFs
(30.1 MB × 5000), fetched, decoded, and pruned back down to a ~3 GB cache. Actual GPU
training time for any single run in the sweep was 20-25 minutes; building the dataset from
a cold start took hours. Two consequences worth acting on:

- **The compute budget for this project should be planned around network/IO time, not
  GPU-hours.** A faster GPU does nothing for a network-bound stage.
- **The processed ~3 GB cache is disposable today** (deleted at the end of every session,
  by design — see `training/auto-enhance-cnn/.gitignore`'s `data/` exclusion). Every time a
  new box was rented this session, the entire multi-hour download-and-decode pipeline ran
  again from zero, including once after a mid-download network failure forced switching
  servers entirely. Persisting that cache somewhere durable (even just the ~3 GB, not the
  ~230 GB of sources) between rented sessions would turn multi-hour setup into a single
  download, and is the highest-leverage operational change available before the next
  training run — independent of anything about the model itself.

### 8.3 The rented environment itself was not uniform, and cost real time

This project went through multiple rented GPU instances this session — one lost outbound
network access mid-run (unrecoverable from inside an unprivileged container) and had to be
abandoned after partial progress; another required debugging Secure Boot / kernel module
signing before the GPU was usable at all. Neither is a framework bug, but both are why
"time to first training run" was dominated by environment troubleshooting rather than
anything captured in `train.py`. Worth internalising for next time: **verify outbound
network health and `nvidia-smi` succeed before starting the multi-hour data pipeline**, not
after — a 30-second check would have caught the network failure before hours of download
were sunk into a box that couldn't be used for training anyway.

### 8.4 The sweep methodology gap (§4) is itself a process lesson

Running a proper sweep needs to be planned as a controlled experiment _before_ renting
GPU time, not improvised across two rounds while the meter is running. The confounded
`bighead` comparison in round 1 happened because it was quicker to change two things and
see if the number went up than to isolate one variable at a time under time pressure —
which is exactly the situation an ablation script (§4's recommendation) is meant to
prevent by making "vary one thing from a fixed baseline" the path of least resistance
instead of the disciplined-but-slower alternative.

---

## Summary of code changes in this pass

| File              | Change                                                                                                                                                                                           |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `train.py`        | `param_penalty` redefined as a saturation-only guard (§2); added `--patience` early stopping (§3)                                                                                                |
| `metrics.py`      | `fit_reference_params` returns its own convergence loss; added cosine LR decay; added `init="random"` for identifiability testing (§6)                                                           |
| `evaluate.py`     | New report §5 "Reference stability" (fit-convergence + identifiability check); `--identifiability-n` flag (§6)                                                                                   |
| `dataset.py`      | `discover_stems`/`split_stems`/`FiveKPairs` now handle multi-expert keys, fully backward compatible (§7)                                                                                         |
| `prepare_data.py` | `--experts` flag; per-expert target fetching; renamed `expertC/` → `expert_targets/` intermediate dir (§7)                                                                                       |
| `test_dataset.py` | **New.** 15 checks on multi-expert key parsing and the train/val leakage guard                                                                                                                   |
| `README.md`       | Updated CLI docs for the above; corrected the "Wiring the result into the app" section, which had gone stale — that work is already shipped in `src/features/ai-enhance/lib/auto-enhance-cnn.ts` |

All of the above pass `test_render.py`, `test_dataset.py`, and `smoke_test.py` locally on
CPU with synthetic data. None of it has been confirmed to actually improve real-data
metrics — that requires the re-training run described in §5.

---

# Round 3 — September 2026: making the next training run accurate, app-faithful and hard to overfit

**Why this round exists.** After shipping, the app's Auto was measured against real photos
while fixing Light ▸ Auto (single undo step, Lightroom scope, per-parameter blend). That work
showed the model's weaknesses are not only the `param_penalty` story of §2 — several are in
how the model is _trained and judged relative to how the app uses it_. This round fixes the
pipeline. **No model was trained**: no GPU and no FiveK cache were available, so every change is
verified with unit/property tests and the CPU smoke test, and §R3.8 lists what a GPU run must
show before anything ships.

## R3.1 How the findings were produced

- **11 real RAW files** (7 Sony ARW, 3 Canon CR2, 1 Panasonic RW2) decoded twice with rawpy:
  the training decode (`no_auto_bright=True`) and the app's decode (LibRaw defaults, i.e.
  `decodeRawFull` in `src/engine/codec/decode/raw-decoder.ts`: camera WB, 8-bit, AHD,
  auto-bright on). The shipped ONNX model was run on both with onnxruntime.
- The app's current shader (`src/engine/render/shaders.ts`) and colour code
  (`src/engine/codec/color/conversions.ts`) were re-diffed against `lumen_render.py`.
- The app's heuristic (`computeAutoEnhance`) was run through vitest on the same pixel data as
  the new Python port (`heuristic.py`).

## R3.2 Findings

### 1. The model is shown a different kind of photo than it was trained on (the biggest one)

Training inputs are `no_auto_bright` renders; the app hands the model LibRaw's auto-bright
decode. Brightness difference (mean linear luma, app ÷ training, in EV):

| file         | EV brighter in the app |     | file         | EV brighter in the app |
| ------------ | ---------------------- | --- | ------------ | ---------------------- |
| DSC09957.ARW | +0.53                  |     | DSC09965.ARW | +1.22                  |
| DSC09958.ARW | +0.39                  |     | IMG_8199.CR2 | 0.00                   |
| DSC09960.ARW | 0.00                   |     | IMG_8208.CR2 | 0.00                   |
| DSC09961.ARW | 0.00                   |     | IMG_8234.CR2 | **+4.57**              |
| DSC09962.ARW | 0.00                   |     | lx7.rw2      | +0.80                  |
| DSC09964.ARW | +1.55                  |     |              |                        |

Auto-bright maps the 99th percentile to white, so frames that already clip are unchanged and
dark frames are lifted a lot. The model's answers change far more than the brightness does:
on DSC09965, highlights +59 → +16, blacks −17 → +5, saturation −4 → −19 between the two
decodes of the _same_ photo. JPEG/HEIC sources (camera-finished) were never in training at
all. **Fix:** `prepare_data.py --input-render app` (default) decodes exactly like the app;
`augment.py` adds ±1 EV / tone-curve / saturation jitter so the model also generalises to
camera JPEGs and to the spread auto-bright produces.

### 2. The model learns sliders the app never applies

The model predicts temp/tint together with the rest, so its Light / Vibrance / Saturation
outputs assume a white-balance correction happens too. The app's Auto (owner rule, Sept 2026)
applies Light + Vibrance + Saturation only. **Fix:** `--params light,vibsat` (default) masks
temp/tint to exactly 0 in training _and_ in the exported graph — the other eight are then
optimal without WB. The ONNX contract (10 outputs) is unchanged; `export_onnx.py` asserts it.

### 3. The renderer port missed one clamp

The shader runs the HSL mixer even at defaults: `hsl2rgb(rgb2hsl(clamp(v, 0, 1)))` for every
pixel with HSL saturation > 0.01 — i.e. chromatic pixels are clamped to [0, 1] before
vibrance/saturation. `lumen_render.py` skipped it, so bright saturated pixels were rendered
differently in training than in the app. **Fix:** `_hsl_pass_clamp`, with a test for both the
chromatic and achromatic case.

### 4. Every reported number so far was measured on the split that chose the model

`train.py` picked `best.pt` on val and `evaluate.py` reported on the same val — optimistic
by construction. **Fix:** `split_three` → train / val / test (grouped by base image). Val
selects, test reports. The test split is the same seeded images r2_big was validated on, so
new test numbers are directly comparable to the August table (r2_big itself remains
optimistic there — it was selected on those images).

### 5. The strongest anti-overfitting lever was ruled out by a wrong comment

`dataset.py` said exposure / WB jitter "would corrupt the supervision signal". It would not:
training is end-to-end through the renderer against the expert's _image_, so jittering only
the input changes which correction is needed and the pixel loss teaches exactly that.
`test_augment.py` proves the key property: an input made 0.7 EV darker is restored to within
1.5e-7 by the renderer's +0.7 EV. With only flip + crop, r2_big reached train L1 0.034 vs
val 0.059 at its best epoch (val 73 % worse), then kept training to epoch 100. WB jitter is
still excluded — the app cannot undo a cast it never corrects.

### 6. Model selection ignored colour, and the model never saw the histogram

Loss and selection were sRGB L1 only; ΔE was reported as CIE76 only. Exposure and endpoints
are questions about the tonal _distribution_, which a globally pooled 224² CNN sees only
indirectly. **Fix:** loss = L1 + 0.5 × ΔE76/100 (comparable magnitudes at r2_big's level),
selection on val ΔE, CIEDE2000 reported (verified against Sharma et al.'s published test
pairs), and a statistics branch (soft luma/RGB histograms + moments, ONNX-safe ops).

### 7. A latent data bug

`prepare_data.py` wrote the _first-listed_ expert as the plain `{stem}_gt.png`, which
`dataset.py` reads as Expert C — `--experts A,C` would have trained on A labelled as C. Never
triggered (only C was ever cached). **Fix:** Expert C is always the plain name.

### 8. int8 is not safe to ship

Re-exporting r2_big with onnxruntime 1.30, int8 drifts up to **0.69** in tanh units
(≈69 slider points) on random inputs, not the ~6e-05 recorded in round 1. The app ships fp16
(drift 3e-03), so nothing is broken — `export_onnx.py` now warns loudly on int8.

## R3.3 What changed

| File                                   | Change                                                                                                                                                          | Finding |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| `prepare_data.py`                      | `--input-render app\|flat` (default app), `cache_meta.json`, refuses to mix renders, C-always-plain naming                                                      | 1, 7    |
| `augment.py` (new)                     | exposure / tone / saturation jitter on the input only, one draw for both resolutions                                                                            | 1, 5    |
| `dataset.py`                           | photometric aug, `split_three`, `filter_experts`, cache meta; corrected comment                                                                                 | 4, 5    |
| `lumen_render.py`                      | HSL-pass clamp; source paths updated to the v2 layout                                                                                                           | 3       |
| `model.py`                             | statistics branch, avg+max pooling, parameter mask, `arch` in checkpoints (r2_big still loads)                                                                  | 2, 6    |
| `train.py`                             | ΔE term, EMA (per step), backbone LR ×0.1, frozen-backbone warm start, warmup + cosine, selection on val ΔE, `--init` fine-tuning, `split.json` / `config.json` | 4, 5, 6 |
| `metrics.py`                           | CIEDE2000, training-safe ΔE loss, reference fit over active params only                                                                                         | 2, 6    |
| `heuristic.py` (new)                   | Python port of `computeAutoEnhance`, verified identical to the TypeScript                                                                                       | –       |
| `evaluate.py`                          | test split, Expert-C scoring, heuristic / CNN / blend table, `CNN_TRUST` fitted on val, EV-consistency test, generalisation-gap row                             | 2, 4    |
| `sweep.py` + `sweep_config.json` (new) | one-change-per-variant ablation over seeds, mean ± sd summary (§4's open recommendation)                                                                        | –       |
| `export_onnx.py`                       | app I/O contract check (names, shape, masked outputs = 0), int8 warning                                                                                         | 2, 8    |
| tests                                  | `test_augment.py` (new, 18 checks), HSL checks in `test_render.py`, smoke test covers all of it                                                                 | –       |

**Anti-overfitting, in one place:** input augmentation (the big one), up to 5× more labels
via pretraining on experts A–E then fine-tuning on C, EMA weights, a 10× lower backbone LR
with a frozen warm start (keeps ImageNet features instead of re-fitting them to 4 k images),
early stopping on val ΔE, and a held-out test split that exposes over-selection.

## R3.4 What was verified here (CPU, no FiveK)

- `test_render.py`, `test_dataset.py`, `test_augment.py`: all pass.
- `smoke_test.py`: synthetic cache → train (aug, stats, mask, EMA, split) → evaluate on test
  (blend table, fitted trust, EV consistency) → sweep dry run → export (contract OK, temp/tint
  exactly 0) → r2_big still loads and exports.
- A real 2-variant × 2-seed sweep on synthetic data wrote a correct mean ± sd summary.
- Heuristic port vs the app's TypeScript on four synthetic frames: identical.
- CIEDE2000 vs Sharma et al. reference pairs: identical to 4 decimals.

None of this says the next model will be better — only that the pipeline now measures and
trains the right thing.

## R3.5 What the next GPU run must show (pass/fail)

Build the cache with `--input-render app` and experts A–E, then follow the README runbook.
**First, evaluate r2_big on that same app-render test split** — that is the baseline, since
its August numbers came from a different input decode and a selection-contaminated split.

| criterion     | pass if                                                                                                  |
| ------------- | -------------------------------------------------------------------------------------------------------- |
| Image quality | test PSNR and ΔE2000 (Expert C, app render) beat r2_big's on the same split                              |
| What ships    | "blend — CNN_TRUST fitted on val" ≥ both "heuristic only" and "CNN only" on test                         |
| Robustness    | EV-consistency error < 0.25 EV (a correct model shifts exposure by ∓1 EV)                                |
| Overfitting   | at the selected epoch, val − train L1 well under r2_big's 0.025, and test − val ≈ 0                      |
| Attribution   | in the sweep, keep a round-3 change only if removing it worsens test ΔE2000 by more than the seed spread |

If it passes: ship the fp16 export, run `pnpm models:manifest`, and copy the recommended
`CNN_TRUST` into `src/features/ai/lib/auto-enhance-cnn.ts` (README "Shipping a new checkpoint").

## R3.6 Still open

- Camera-JPEG inputs are only approximated (tone-curve jitter); a JPEG-rendered FiveK input
  set would be the proper fix.
- `heuristic.py` must be kept in sync with `auto-enhance.ts` by hand (a thresholds change there
  invalidates the fitted `CNN_TRUST`).
- The backbone is still MobileNetV3-Small at 224 px, chosen for the ~5 MB budget; revisit only
  if the sweep shows the head, not the features, is the bottleneck.
