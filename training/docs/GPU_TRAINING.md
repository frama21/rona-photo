# GPU Training Runbook (PyTorch / CUDA, NVIDIA Linux)

Train the six LUMEN models on a remote NVIDIA box (rented cloud GPU or an SSH
machine), export them to **ONNX**, and copy the `.onnx` files back into the web
app. This is the fast path for **production-quality** weights — far quicker than
training on a laptop, and it keeps your workstation free.

The subsystem is **PyTorch → ONNX** end to end. Models are exported with
`torch.onnx.export` (**opset 17**, legacy TorchScript exporter — `dynamo=False`)
and run in-browser by **ONNX Runtime Web only** — the **WebGPU execution
provider** (iGPU acceleration on GPU-less laptops and mobile) with a **wasm (CPU)
fallback** for older iOS Safari. There is no TensorFlow, TensorFlow.js, or Keras
anywhere in training or the frontend.

> Sibling docs: [`PRD.md`](PRD.md) · [`PRINCIPLES.md`](PRINCIPLES.md) ·
> [`SPEC.md`](SPEC.md) · [`TDD.md`](TDD.md) · [`ARCHITECTURE.md`](ARCHITECTURE.md).
> Quickstart and CPU setup are in the training [`README.md`](../README.md).

## The six models

Everything lives in the **`lumen_ai_engine`** Python package. Three architectures
cover the six deployed models; each is a PyTorch `nn.Module` exported to one
`.onnx` file with a **fixed basename**. The architecture and the size **tier**
(`mobile` / `low` / `mid`) are internal ids — they are **never** part of the
filename. All ops map to ORT-Web WebGPU/wasm kernels (Conv, GELU/ReLU,
PixelShuffle→DepthToSpace, Resize/Upsample, Sigmoid, Add, Clip, grouped/depthwise
Conv, LayerNorm).

| ONNX file | Task | Architecture | Config group | Input → Output |
|---|---|---|---|---|
| `denoise.onnx` | Denoise | **NAFNet** | `configs/denoise/*.yaml` | `[1,3,H,W]` dyn → `[1,3,H,W]` clamped 0..1 |
| `superres-x2.onnx` | Super-resolution 2× | **PLKSR** | `configs/sr/x2_*.yaml` | `[1,3,H,W]` dyn → `[1,3,2H,2W]` |
| `superres-x4.onnx` | Super-resolution 4× | **PLKSR** | `configs/sr/x4_*.yaml` | `[1,3,H,W]` dyn → `[1,3,4H,4W]` |
| `segment-subject.onnx` | Select Subject | **U2Net** | `configs/segmentation/subject.yaml` | `[1,3,256,256]` → `[1,1,256,256]` sigmoid |
| `segment-background.onnx` | Select Background | **U2Net** (own model) | `configs/segmentation/background.yaml` | `[1,3,256,256]` → `[1,1,256,256]` sigmoid |
| `segment-sky.onnx` | Select Sky | **U2Net** | `configs/segmentation/sky.yaml` | `[1,3,256,256]` → `[1,1,256,256]` sigmoid |

**Normalization contract (all six models).** Inputs are **NCHW, RGB, float32,
range `[0,1]`** — the frontend feeds raw pixels divided by 255 with **no mean/std
and no `[-1,1]` shift**. Train and export against `[0,1]` too, or the deployed
weights will be miscalibrated. IO tensor names are **`input`** / **`output`**.

Notes that matter for training:

- **NAFNet** (denoise): a nonlinear-activation-free restoration net (SimpleGate +
  simplified channel attention). `forward` returns the **clean image**, clamped
  `clamp(x, 0, 1)`, so the exported model emits the result directly (one forward
  pass, no frontend post-math). Fully convolutional → **dynamic H/W**. Noise is
  synthesised on the fly (Gaussian σ 0..0.2, optional Poisson — see the denoise
  config `noise.*`). Tiers scale `width` and the number of enc/dec/middle blocks.
- **PLKSR** (super-res): Partial Large-Kernel single-image SR. The tail is a
  `Conv → nn.PixelShuffle(scale)` upsampler, which exports as **DepthToSpace** in
  ONNX. Trained and exported **separately per scale** (x2 and x4 are distinct
  weights and distinct `.onnx` files). Fully convolutional → **dynamic H/W**.
  Output is in `[0,1]` (the frontend also clamps in `runTiledImageModel`'s
  `clamp01`). Tiers scale channel width and the number of PLKSR blocks.
- **U2Net** (segmentation): a nested U-structure (RSU blocks) with
  **`num_classes=1`** and a **sigmoid** head → a single-channel probability map.
  Fixed **256×256** input → **`[1,1,256,256]`**. The **same architecture** trains
  all three segmenters — only the config's data dirs and output name differ.
  There are **three separate trained binary models**, **not** one multi-class
  softmax/argmax model:
  - **Select Background is its own model** trained on **inverted** saliency masks
    (see [§3](#3-datasets)), **not** the subject inverted at runtime.
  - **Select Sky** is trained on ADE20K sky and replaces the old JS heuristic;
    that heuristic survives only as a frontend fallback (`generateSkyMask` in
    `src/features/masking/api/ai-mask.ts`) when `segment-sky.onnx` isn't deployed.

### Pipeline at a glance

```mermaid
flowchart LR
  A[rsync training/ to GPU box] --> B[python venv<br/>+ CUDA torch]
  B --> C[download datasets<br/>DIV2K · DUTS · ADE20K · background]
  C --> D[python -m lumen_ai_engine.scripts.train<br/>Hydra · AdamW + Cosine]
  D --> E[python -m lumen_ai_engine.scripts.export_all<br/>torch.onnx.export → onnx_models/*.onnx]
  E --> F[collect → lumen-onnx-models.tgz]
  F --> G[scp back → tar -xzf -C public/models/]
  G --> H[app auto-uses via ORT-Web WebGPU EP]
```

## Prerequisites (on the GPU box)

- A recent **NVIDIA driver** — `nvidia-smi` must work. No system CUDA toolkit is
  needed; the CUDA build of PyTorch bundles its own runtime libraries.
- **`python3`** 3.10–3.12.
- **`git`** / **`rsync`**, **`curl`**, **`unzip`** (dataset download + code sync).
- Disk: budget ~10–15 GB for datasets (DIV2K ~4 GB, DUTS ~600 MB, ADE20K ~1 GB)
  plus the CUDA PyTorch wheel (~2.5 GB).

Sanity check before you start:

```bash
nvidia-smi   # driver + GPU visible?
python3 --version
```

## 1. Get the code onto the box

Only the `training/` folder is needed. From your workstation (repo root):

```bash
rsync -av --delete \
      --exclude '.venv' --exclude 'data' --exclude 'runs' \
      --exclude 'onnx_models' --exclude '__pycache__' \
      training/  <user>@<gpu-box>:~/lumen-training/
```

(Or `git clone` the repo on the box and `cd repo/training`.) Everything below is
run from `~/lumen-training/`.

## 2. One-time setup

Create the environment and install the CUDA build of PyTorch plus `lumen_ai_engine`:

```bash
cd ~/lumen-training
python3 -m venv .venv
. .venv/bin/activate
pip install -U pip wheel

# CUDA build of PyTorch — match the index to your GPU (see table below)
pip install torch torchvision --index-url https://download.pytorch.org/whl/cu124

# the training stack (onnx, onnxruntime, hydra-core, numpy, pillow, pytest, …)
# plus this package, editable
pip install -r requirements-gpu.txt
pip install -e .
```

Then **verify the GPU is actually usable** (not just that the wheel imports):

```bash
python -c "import torch; assert torch.cuda.is_available(); \
  x=torch.randn(1024,1024,device='cuda'); (x@x).sum().item(); print('CUDA OK', torch.cuda.get_device_name(0))"
```

### Pick the right CUDA wheel — cu124 default, cu128 for Blackwell

Match the PyTorch index URL to your GPU generation:

| GPU generation | Example cards | Index URL | Requires |
|---|---|---|---|
| Ampere / Ada / Hopper | RTX 30xx, RTX 40xx, A10, A100, T4, L4 | `https://download.pytorch.org/whl/cu124` (default) | torch ≥ 2.2 |
| **Blackwell (sm_120)** | **RTX 50-series** (5090/5080/…) | `https://download.pytorch.org/whl/cu128` | **torch ≥ 2.7** |

> **Blackwell / RTX 50-series is a hard requirement, not a preference.** The
> default cu124 wheels have **no sm_120 kernels**, so on a 50-series card
> `torch.cuda.is_available()` may be true yet every kernel launch fails. You
> **must** install from the **cu128** index:
>
> ```bash
> pip install torch torchvision --index-url https://download.pytorch.org/whl/cu128
> ```

Optional — confirm the stack runs before touching real data (builds one model
per architecture, does a short CPU train, exports ONNX on procedural data,
asserts each `.onnx` exists and round-trips through onnxruntime):

```bash
make smoke   # python -m lumen_ai_engine.smoke — build → 2-step train → export → ORT-validate
make test    # pytest — incl. torch→ONNX→onnxruntime round-trip
```

## 3. Datasets

Fetch and arrange everything under `training/data/` (idempotent — skips any
dataset whose target dir already has files):

```bash
bash scripts/download_datasets.sh
```

| Model(s) | Dataset | Source | Lands in |
|---|---|---|---|
| `superres-x2` / `superres-x4` | **DIV2K** (800 + 100 HR, ~4 GB) | `data.vision.ee.ethz.ch` | `data/superres/{train,val}/HR/` |
| `denoise` | **DIV2K clean** (noise synthesised on the fly) | symlinked from superres | `data/denoise/{train,val}/clean/` |
| `segment-subject` | **DUTS-TR** (~10.5k images + masks) | `saliencydetection.net` | `data/segmentation/subject/{train,val}/{images,masks}/` |
| `segment-background` | **derived** — inverse of DUTS subject masks | `make_background_masks.py` | `data/segmentation/background/{train,val}/{images,masks}/` |
| `segment-sky` | **ADE20K** → binary sky (class 3) | `data.csail.mit.edu` + `make_sky_masks.py` | `data/segmentation/sky/{train,val}/{images,masks}/` |

Details:

- **Denoise** reuses the clean DIV2K images (symlinked); the denoise dataset adds
  Gaussian(+optional Poisson) noise per step, so no separate noisy set is
  downloaded. For real noisy/clean pairs you can substitute **SIDD** into
  `data/denoise/*`.
- **Background** masks are `255 − subject_mask`, reusing the DUTS images — this is
  why background is a **dedicated trained model**, not a runtime inversion.
- **Sky** masks come from ADE20K semantic labels remapped to a binary sky mask
  (class 3).
- Masks share the image **basename** with a `.png` extension (the segmentation
  loader depends on this).
- If a source host is down, drop the corresponding zip (e.g. `DUTS-TR.zip`) into
  `data/` from any mirror and re-run — the script picks it up.

**No dataset? It still runs.** The data layer falls back to **procedural**
images/masks when a data dir is empty or `data.synthetic: true`, so you can
exercise the full train→export path offline. Procedural weights are for plumbing
only — not shippable.

## 4. Train

Training is driven by **Hydra**. `configs/base.yaml` holds the shared defaults
(**AdamW** optimizer, LR scheduler — **Cosine** / **MultiStep** / **Polynomial**
— EMA, mixed precision, export settings, `device: auto` → CUDA when available).
Each task/tier is a config group file under `configs/denoise/`, `configs/sr/`, and
`configs/segmentation/` that composes onto the base. Pick one with
`experiment=<group>/<tier>` and override any field inline.

Losses / metrics per task:

| Task | Loss | Metric | Monitor |
|---|---|---|---|
| super-res, denoise | `charbonnier` (+ optional perceptual) | `psnr` (clamped MSE → finite, never `inf`) | `val_psnr` (higher better) |
| segmentation | `bce_dice` | `iou` | `val_iou` (higher better) |

Train one model at a time (recommended — run the priority models first):

```bash
. .venv/bin/activate

python -m lumen_ai_engine.scripts.train experiment=sr/x2_mid
python -m lumen_ai_engine.scripts.train experiment=sr/x4_mid
python -m lumen_ai_engine.scripts.train experiment=denoise/mid
python -m lumen_ai_engine.scripts.train experiment=segmentation/subject
python -m lumen_ai_engine.scripts.train experiment=segmentation/background
python -m lumen_ai_engine.scripts.train experiment=segmentation/sky
```

Convenience `make` wrappers exist for the common cases (each just calls the
corresponding `python -m lumen_ai_engine.scripts.train experiment=…`):

```bash
make train-all           # all six, in order
make train-superres-x2   # experiment=sr/x2_mid
make train-superres-x4   # experiment=sr/x4_mid
make train-denoise       # experiment=denoise/mid
make train-subject       # experiment=segmentation/subject
make train-background    # experiment=segmentation/background
make train-sky           # experiment=segmentation/sky
```

Swap tiers (`mobile` / `low` / `mid`) or override any Hydra field on the CLI:

```bash
python -m lumen_ai_engine.scripts.train experiment=denoise/mobile
python -m lumen_ai_engine.scripts.train experiment=sr/x2_mid data.batch_size=48 optim.lr=2e-4
```

Each run checkpoints the best-by-val-metric weights to `runs/<name>/best.pt`,
streams to stdout, and appends to `runs/<name>/history.csv` (columns
`epoch,train_loss,train_metric,val_metric,lr`; a `*` marks a new best):

```bash
tail -f runs/superres-x2/history.csv     # watch val_psnr climb
tail -f runs/segment-subject/history.csv # watch val_iou climb
nvidia-smi -l 2                          # GPU utilisation / memory
```

**Tuning for a big GPU.** The shipped configs use small, laptop-safe batches. On
a 16–24 GB card, override on the CLI or edit the group yaml:

- Bump `data.batch_size` (e.g. 32–64).
- Set **`data.cache=true`** to RAM-cache decoded, size-capped source images
  (`data.cache_max_side`, default 1024) so epochs stop re-decoding multi-MP files
  every step. Leave it `false` on low-RAM machines / very large datasets.
- Raise `data.num_workers` to match CPU cores for dataloading.

Rough time on a single modern GPU (T4 / A10 / RTX 3090-class): roughly an hour
per model for NAFNet/U2Net, longer for the larger PLKSR tiers; all six in a few
hours. *(Targets — to validate on your hardware.)*

## 5. Collect the models & deploy

Training auto-exports on finish, but you can (re-)export from existing
`runs/<name>/best.pt` checkpoints without retraining. Export writes the
**fixed-basename** `onnx_models/<name>.onnx` (opset 17, `dynamo=False`, IO names
`input`/`output`):

```bash
# one model
python -m lumen_ai_engine.scripts.export experiment=denoise/mid   # -> onnx_models/denoise.onnx

# all six at once
python -m lumen_ai_engine.scripts.export_all                      # -> onnx_models/*.onnx

# bundle them for transfer
python -m lumen_ai_engine.scripts.collect                         # -> lumen-onnx-models.tgz
```

On your workstation (repo root):

```bash
scp <user>@<gpu-box>:~/lumen-training/lumen-onnx-models.tgz .
tar -xzf lumen-onnx-models.tgz -C public/models/
```

That's it — no manifest, no config toggle. The six files land as
`public/models/{denoise,superres-x2,superres-x4,segment-subject,segment-background,segment-sky}.onnx`.
The frontend uses those **fixed model names** and loads `/models/<name>.onnx` via
ONNX Runtime Web with `executionProviders: ["webgpu", "wasm"]` (see
`src/features/ai-enhance/api/ai-session.ts`) — **no WebGL anywhere** — so any
model you drop in is **auto-used on the next run** through the WebGPU EP (wasm
fallback where WebGPU is absent). Image ops tile via `runTiledImageModel` (tile
224, overlap 16, dynamic H/W → models must run at 224 and non-multiple sizes);
segmenters take fixed 256×256 (`src/features/masking/api/ai-mask.ts`).

> **Deploy float32.** Parameter counts are tiny, so the float32 `.onnx` files are
> already small — ship them as-is. INT8/quantization is **optional and
> wasm/CPU-only** (the WebGPU EP lacks dynamic-int op support) and must **not** be
> the default deploy target or size budget. The shipped artifact is always the
> bare `<name>.onnx` (a quantized build, if you make one, is promoted onto that
> same basename); a `.metadata.json` sidecar, if emitted, is **not** loaded by the
> frontend.
>
> Training also copies each export into the app at `../public/models/<name>.onnx`
> when `export.app_public_dir` is set — but that's the *training* checkout. The
> collect → scp → untar flow above is how you get the weights into the
> **deployed** app checkout.
>
> **Cache-busting:** ORT-Web caches models in Cache Storage (`lumen-models`) by a
> versioned URL. If you replace a `.onnx` that users have already cached, bump its
> entry in `MODEL_VERSIONS` in `ai-session.ts` and ship, or returning users keep
> the stale binary.

## 6. (Optional) sanity-check an exported model

The exporter already loads each file in `onnxruntime` (`CPUExecutionProvider`)
and runs a dummy pass, printing `in … -> out …`. You can also benchmark
throughput/latency across tiers:

```bash
python -m lumen_ai_engine.scripts.benchmark   # per-model latency @ target sizes
```

To re-check a file by hand:

```bash
python - <<'PY'
import onnxruntime as ort, numpy as np
path = "onnx_models/superres-x2.onnx"   # or public/models/<name>.onnx
sess = ort.InferenceSession(path, providers=["CPUExecutionProvider"])
inp = sess.get_inputs()[0]
# Segmenters are fixed 256x256; image ops have dynamic H/W — feed a concrete size.
name = inp.name
dims = [1 if i == 0 else (d if isinstance(d, int) else 256) for i, d in enumerate(inp.shape)]  # batch=1, dyn H/W -> 256
x = np.random.rand(*dims).astype("float32")   # inputs are [0,1] float32
out = sess.run(None, {name: x})[0]
print(path)
print("  in ", name, inp.shape, "->", x.shape)
print("  out", out.shape, "range", (round(float(out.min()), 3), round(float(out.max()), 3)))
PY
```

Expected shapes: super-res `[1,3,512,512]` for a 256² input at 2×
(`[1,3,1024,1024]` at 4×); denoise `[1,3,256,256]` with values in 0..1;
segmenters `[1,1,256,256]` with sigmoid values in 0..1.

## Perf & size budgets (targets — to validate)

Parameter counts are small, so **float32** ONNX files stay small — this is the
deploy target (quantization is optional and wasm-only; see [§5](#5-collect-the-models--deploy)):

| Model | Architecture | Params (approx, tier-dependent) | Notes |
|---|---|---|---|
| `denoise` | NAFNet | ~0.5–1.8M | clamped 0..1 output, dynamic H/W |
| `superres-x2` | PLKSR | ~1–5M | PixelShuffle→DepthToSpace, dynamic H/W |
| `superres-x4` | PLKSR | ~1–5M | PixelShuffle→DepthToSpace, dynamic H/W |
| `segment-subject` / `-background` / `-sky` | U2Net | ~0.5–1.1M each | fixed 256×256, sigmoid |

Lower tiers (`mobile` / `low`) sit at the bottom of each range; `mid` at the top.
All figures are **targets — to validate**. Benchmark inference on the **target
devices** (GPU-less laptops with an iGPU, low–mid range laptops, iOS Safari and
Android Chrome) via the WebGPU EP, with the wasm fallback as the floor — the GPU
box is only for *training*, never a proxy for on-device runtime performance.
