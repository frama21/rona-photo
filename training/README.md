# LUMEN · lumen_ai_engine (PyTorch → ONNX)

Trains tiny image models for the LUMEN photo editor and exports them to **ONNX**,
run in-browser by **ONNX Runtime Web** — WebGPU execution provider with a wasm
(CPU) fallback. No TensorFlow anywhere.

| Task | Architecture | Deploy file(s) | I/O |
|---|---|---|---|
| Denoise | **NAFNet** | `denoise.onnx` | `[1,3,H,W] → [1,3,H,W]` (dynamic) |
| Super-Resolution | **PLKSR** (PixelShuffle) | `superres-x2.onnx`, `superres-x4.onnx` | `[1,3,H,W] → [1,3,sH,sW]` (dynamic) |
| Segmentation | **U2Net** (sigmoid) | `segment-subject.onnx`, `segment-background.onnx`, `segment-sky.onnx` | `[1,3,256,256] → [1,1,256,256]` (fixed) |

Full rationale and contracts live in [`docs/`](docs/) — PRD · PRINCIPLES · SPEC ·
TDD · ARCHITECTURE.

## Frontend contract (hard)

Every exported model is **NCHW, RGB, float32, input `[0,1]`** (raw `/255`, no
mean/std, not `[-1,1]`), IO tensor names `input`/`output`, **opset 17**, legacy
exporter (`dynamo=False`). Deploy artifacts are float32; INT8 is optional and
wasm-only. The six files ship under `../public/models/` by their **fixed
basenames** — architecture and tier are internal ids, never the filename.

## Quickstart

```bash
cd training
make setup     # install CPU PyTorch + deps + this package (editable)
make smoke     # build → 2-step train → ONNX export → onnxruntime-validate (offline, no data)
make test      # unit tests
```

`make smoke` needs no datasets and no network: datasets fall back to procedural
data, so it exercises the whole build → train → export → validate path.

## Training

Configs are Hydra-style (each leaf starts with `defaults: [base]`), resolved by
`ConfigManager` (base + leaf deep-merge + CLI dotlist overrides).

```bash
make train-denoise            # python -m lumen_ai_engine.scripts.train -c configs/denoise/mid.yaml
make train-superres-x2
make train-superres-x4
make train-subject
make train-background
make train-sky

# ad-hoc overrides:
python -m lumen_ai_engine.scripts.train -c configs/denoise/mid.yaml \
    --gpu 0 --override training.num_epochs=200 optimizer.lr=1e-4
```

On an NVIDIA GPU, install the CUDA build of torch first (see
[`requirements-gpu.txt`](requirements-gpu.txt) / `docs/GPU_TRAINING.md`), then
`make setup-gpu`.

## Export

Export one checkpoint, or all six deploy slots at once:

```bash
python -m lumen_ai_engine.scripts.export \
    -c configs/denoise/mid.yaml --checkpoint runs/denoise-mid/checkpoint_best.pth

make export-all               # → ../public/models/{denoise,superres-x2,superres-x4,segment-*}.onnx
```

`export_all` maps each deploy slot `config → checkpoint → fixed basename`; a slot
with no checkpoint is still exported (untrained) so the six files always exist.

## Evaluate / benchmark

```bash
python -m lumen_ai_engine.scripts.evaluate  -c configs/segmentation/subject.yaml --checkpoint <ckpt>
python -m lumen_ai_engine.scripts.benchmark -m ../public/models/denoise.onnx --sizes 256x256 512x512
```

## Layout

```
training/
├── docs/                       PRD · PRINCIPLES · SPEC · TDD · ARCHITECTURE
├── configs/                    base.yaml + denoise/ sr/ segmentation/ leaves
├── src/lumen_ai_engine/
│   ├── models/                 nafnet · plksr · u2net (+ registry, layers)
│   ├── datasets/ + data/       task datasets (procedural fallback) + dataloader
│   ├── trainers/               base (owns the loop) + per-task trainers
│   ├── exporters/              onnx_exporter · quantization · pipeline
│   ├── engine/                 config_manager · data_pipeline · training_engine
│   ├── trackers/ benchmarks/   experiment tracking + ONNX inference benchmark
│   ├── utils/                  metrics · losses · seed · logging · amp · …
│   ├── scripts/                train · export · export_all · evaluate · benchmark
│   └── smoke.py                offline end-to-end pipeline check
└── tests/                      models · datasets · exporters · engine · trainers
```

## How the frontend consumes these

The web app loads `/models/<name>.onnx` with ONNX Runtime Web
(`executionProviders: ["webgpu", "wasm"]`), feeds an **NCHW RGB `[0,1]`** tensor,
and tiles image ops (denoise / super-res) with dynamic H/W. Segmentation models
take a fixed 256×256 input and return a `[1,1,256,256]` sigmoid mask. See
[`docs/SPEC.md`](docs/SPEC.md).
