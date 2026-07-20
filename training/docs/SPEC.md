# SPEC.md

## LUMEN Model-Training — Technical Specification

**Version:** 1.0.0  
**Date:** 2026-07-20  
**Status:** Approved

---

## 1. Overview

Dokumen ini mendefinisikan spesifikasi teknis lengkap untuk LUMEN Model-Training, sebuah framework training berbasis PyTorch yang menghasilkan model ONNX untuk fitur image enhancement di web frontend.

---

## 2. System Context

```
┌─────────────────────────────────────────────────────────────┐
│                      LUMEN Model-Training                   │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │   NAFNet    │  │    PLKSR    │  │      U2Net          │  │
│  │   Denoise   │  │  Super-Res  │  │   Segmentation      │  │
│  │   Trainer   │  │   Trainer   │  │     Trainer         │  │
│  └──────┬──────┘  └──────┬──────┘  └──────────┬──────────┘  │
│         │                │                    │             │
│         └────────────────┼────────────────────┘             │
│                          ▼                                  │
│              ┌─────────────────────┐                        │
│              │   ONNX Exporter     │                        │
│              │  + Quantization     │                        │
│              └──────────┬──────────┘                        │
│                         │                                   │
│                         ▼                                   │
│              ┌─────────────────────┐                        │
│              │   model.onnx        │                        │
│              │   metadata.json     │                        │
│              └──────────┬──────────┘                        │
└─────────────────────────┼───────────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────────────┐
│                    FRONTEND (Web Browser)                    │
│  ┌─────────────────────────────────────────────────────┐   │
│  │           ONNX Runtime Web (WebGPU/WASM)             │   │
│  │  ┌─────────┐ ┌─────────┐ ┌──────────┐ ┌─────────┐  │   │
│  │  │ Denoise │ │ Upscale │ │  Masking │ │ Preview │  │   │
│  │  │ <10MB   │ │ <10MB   │ │ <10MB    │ │ <1MB    │  │   │
│  │  └─────────┘ └─────────┘ └──────────┘ └─────────┘  │   │
│  └─────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

---

## 3. Component Specification

### 3.1 Model Architectures

#### 3.1.1 NAFNet (Denoise)

**Purpose:** Image denoising dengan efisiensi CPU tinggi

**Architecture:**
```
Input: (B, 3, H, W)

Shallow Feature Extraction:
  Conv3x3(3 -> C) where C in {32, 64}

NAFBlock x N:
  For each block:
    |- LayerNorm
    |- Conv1x1(C -> 2C)
    |- DepthwiseConv3x3(2C -> 2C)
    |- SimpleGate: split(2C -> C, C), multiply
    |- Conv1x1(C -> C)
    |- Residual: x + beta * y

    |- LayerNorm
    |- Conv1x1(C -> 2C)  [FFN]
    |- SimpleGate
    |- Conv1x1(C -> C)
    |- Residual: x + gamma * y

Output:
  Conv3x3(C -> 3)
  Global Residual: Input + Output
```

**Hyperparameters:**
| Parameter | Mobile | Laptop Low | Laptop Mid |
|-----------|--------|------------|------------|
| `width` (C) | 32 | 48 | 64 |
| `num_blocks` (N) | 4 | 6 | 8 |
| `dw_expand` | 2 | 2 | 2 |
| `ffn_expand` | 2 | 2 | 2 |
| **Total Params** | ~0.5M | ~1.1M | ~1.8M |

**Input/Output:**
- Input: RGB image, range [0, 1] (raw /255, NO mean/std, NO [-1, 1]); NCHW float32
- Output: Denoised RGB image, clamped to [0, 1]
- Dynamic axes: batch, height, width

**Training:**
- Loss: L1 + SSIM (weighted: 0.8 * L1 + 0.2 * (1 - SSIM))
- Optimizer: AdamW, lr=1e-3, weight_decay=1e-4
- Scheduler: CosineAnnealingLR, T_max=300
- Augmentation: RandomCrop, HorizontalFlip, RandomRotation(+-15deg)
- Noise types: Gaussian (sigma in [5, 50]), Poisson, real noise

---

#### 3.1.2 PLKSR (Super-Resolution)

**Purpose:** Image super-resolution 2x dan 4x

**Architecture:**
```
Input: (B, 3, H, W) — Low Resolution

Feature Extraction:
  Conv3x3(3 -> C)

PLKBlock x N:
  For each block:
    |- Conv3x3(C -> C)
    |- Pixel Attention:
    |   |- GlobalAveragePool(C -> 1x1xC)
    |   |- Conv1x1(C -> C)
    |   |- Sigmoid
    |   |- Multiply dengan feature map
    |- Conv3x3(C -> C)
    |- Residual Connection

Upsampling:
  If scale=2: PixelShuffle(2) + Conv3x3
  If scale=4: PixelShuffle(2) -> PixelShuffle(2) + Conv3x3

Output: Conv3x3(C -> 3)
```

**Hyperparameters:**
| Parameter | Mobile (2x) | Laptop Low (2x/4x) | Laptop Mid (4x) |
|-----------|-------------|---------------------|-----------------|
| `width` (C) | 32 | 48 | 64 |
| `num_blocks` (N) | 8 | 10 | 12 |
| `scale` | 2 | 2 or 4 | 4 |
| **Total Params** | ~1M | ~2M | ~5M |

**Input/Output:**
- Input: LR image, bicubic downsampled dari HR
- Output: SR image, same size as HR
- Dynamic axes: batch, height, width

**Training:**
- Loss: L1 (primary) + Perceptual (VGG19, optional) + GAN (optional, untuk final tuning)
- Optimizer: Adam, lr=2e-4
- Scheduler: MultiStepLR, milestones=[200, 400, 600], gamma=0.5
- Patch size: 64x64 (LR) -> 128x128 (HR for 2x), 256x256 (HR for 4x)

---

#### 3.1.3 U2Net (Segmentation / Masking)

**Purpose:** Binary foreground/mask segmentation. Deployed as **three separate trained
binary models** — `segment-subject`, `segment-background`, `segment-sky` — each a single-channel
sigmoid mask. `segment-background` is its own model trained on inverted subject masks;
`segment-sky` is trained on ADE20K sky. (There is **no** single multi-class model.)

**Architecture:**
```
Input: (1, 3, 256, 256) — Fixed size

Encoder (U-square structure):
  Level 1: ConvBlock x 2 -> MaxPool
  Level 2: ConvBlock x 2 -> MaxPool
  Level 3: ConvBlock x 3 -> MaxPool
  Level 4: ConvBlock x 3 -> MaxPool
  Level 5: ConvBlock x 3 -> MaxPool
  Level 6: ConvBlock x 3 (bottleneck)

Decoder:
  Level 5': Upsample + Concat(L5) + ConvBlock x 3
  Level 4': Upsample + Concat(L4) + ConvBlock x 3
  Level 3': Upsample + Concat(L3) + ConvBlock x 2
  Level 2': Upsample + Concat(L2) + ConvBlock x 2
  Level 1': Upsample + Concat(L1) + ConvBlock x 2

Output Heads:
  Side Output: Conv1x1 untuk setiap level (supervision)
  Final Output: Fusion dari semua side outputs

  num_classes: 1 (single foreground channel)
  Activation: Sigmoid -> per-pixel probability [0, 1]
```

**Hyperparameters:**
| Parameter | Mobile | Laptop Low | Laptop Mid |
|-----------|--------|------------|------------|
| `base_channels` | 16 | 32 | 32 |
| `num_classes` | 1 | 1 | 1 |
| `input_size` | 256x256 | 256x256 | 256x256 |
| **Total Params** | ~0.5M | ~1.1M | ~1.1M |

**Input/Output:**
- Input: RGB image, resized ke 256x256, normalized [0, 1]
- Output: Sigmoid mask `(1, 1, 256, 256)` — per-pixel foreground probability [0, 1]
- Fixed input size (256x256); one model per mask type (subject / background / sky)

**Training:**
- Loss: BCE + Dice on the sigmoid output (weighted: 0.5 * BCE + 0.5 * Dice)
- Optimizer: AdamW, lr=1e-4, weight_decay=1e-5
- Scheduler: PolynomialLR, power=0.9
- Augmentation: RandomScale(0.5-2.0), RandomCrop(512), ColorJitter

---

### 3.2 Dataset Specification

#### 3.2.1 Denoise Dataset

```python
class DenoiseDataset(Dataset):
    """Dataset for image denoising.

    Directory structure:
        root/
        ├── noisy/     # Noisy images
        └── clean/     # Clean ground truth

    Args:
        root: Path to dataset directory.
        split: 'train' or 'val'.
        noise_type: 'gaussian', 'poisson', 'real', or 'mixed'.
        noise_level: Tuple (min, max) sigma for Gaussian.
        transform: Optional transform pipeline.
        image_size: Target crop size.
    """
```

**Data Pipeline:**
1. Load clean image
2. Generate noisy version (synthetic) atau load noisy (real)
3. RandomCrop ke `image_size` (training) atau CenterCrop (val)
4. Normalize ke [0, 1] (raw /255, no mean/std)
5. Convert ke Tensor (C, H, W)

**Supported Formats:** PNG, JPG, TIFF, NPY (numpy arrays)

---

#### 3.2.2 Super-Resolution Dataset

```python
class SuperResolutionDataset(Dataset):
    """Dataset for super-resolution.

    Directory structure:
        root/
        ├── HR/        # High resolution images
        └── LR/        # Low resolution (pre-generated)

    OR (on-the-fly downsample):
        root/
        └── HR/        # Only HR, LR generated on-the-fly

    Args:
        root: Path to dataset directory.
        scale: Upscaling factor (2 or 4).
        split: 'train' or 'val'.
        pre_downsample: If True, load pre-generated LR.
        degradation: 'bicubic', 'blur', 'noise', 'real'.
    """
```

**Data Pipeline:**
1. Load HR image
2. Generate LR (bicubic downsample) atau load pre-generated
3. RandomCrop HR patch -> corresponding LR patch
4. Augmentation: HorizontalFlip, VerticalFlip, RandomRotation90
5. Normalize ke [0, 1]

---

#### 3.2.3 Segmentation Dataset

```python
class SegmentationDataset(Dataset):
    """Dataset for image segmentation.

    Supports COCO, ADE20K, dan custom formats.

    Directory structure (COCO-style):
        root/
        ├── images/
        │   ├── train/
        │   └── val/
        └── annotations/
            ├── instances_train.json
            └── instances_val.json

    Args:
        root: Path to dataset directory.
        split: 'train' or 'val'.
        classes: List of class names to segment.
        image_size: Target size (default 256).
    """
```

One dataset instance per mask type (subject / background / sky); each yields a single-channel
binary target for its own trained model. `background` targets are inverted `subject` masks.

**Data Pipeline:**
1. Load image dan annotation (mask atau polygon)
2. Resize ke 256x256
3. Generate single-channel binary mask (foreground = 1)
4. Augmentation: RandomFlip, RandomScale, ColorJitter
5. Normalize ke [0, 1]

---

### 3.3 Training Pipeline Specification

#### 3.3.1 BaseTrainer (Abstract)

```python
class BaseTrainer(ABC):
    """Base class untuk semua trainers.

    Responsibilities:
    - Setup model, optimizer, scheduler, loss function
    - Training loop dengan logging dan checkpointing
    - Validation loop dengan metrics calculation
    - Export ke ONNX setelah training selesai

    Args:
        config: TrainingConfig object.
        model: PyTorch model.
        train_loader: Training dataloader.
        val_loader: Validation dataloader.
        device: torch.device.
    """

    @abstractmethod
    def compute_loss(self, prediction, target) -> torch.Tensor:
        """Compute loss for current task."""
        ...

    @abstractmethod
    def compute_metrics(self, prediction, target) -> dict:
        """Compute evaluation metrics."""
        ...

    def train_epoch(self) -> dict:
        """Run one training epoch."""
        ...

    def validate(self) -> dict:
        """Run validation."""
        ...

    def fit(self, num_epochs: int) -> None:
        """Full training loop."""
        ...
```

#### 3.3.2 DenoiseTrainer

```python
class DenoiseTrainer(BaseTrainer):
    """Trainer untuk denoising task."""

    def compute_loss(self, prediction, target):
        l1_loss = F.l1_loss(prediction, target)
        ssim_loss = 1 - ssim(prediction, target)
        return 0.8 * l1_loss + 0.2 * ssim_loss

    def compute_metrics(self, prediction, target):
        return {
            'psnr': calculate_psnr(prediction, target),
            'ssim': calculate_ssim(prediction, target),
        }
```

#### 3.3.3 SRTrainer

```python
class SRTrainer(BaseTrainer):
    """Trainer untuk super-resolution task."""

    def __init__(self, *args, use_perceptual=False, use_gan=False, **kwargs):
        super().__init__(*args, **kwargs)
        self.use_perceptual = use_perceptual
        self.use_gan = use_gan
        if use_perceptual:
            self.vgg = VGG19PerceptualLoss().to(self.device)

    def compute_loss(self, prediction, target):
        l1_loss = F.l1_loss(prediction, target)
        loss = l1_loss

        if self.use_perceptual:
            perceptual_loss = self.vgg(prediction, target)
            loss += 0.1 * perceptual_loss

        if self.use_gan:
            # GAN loss computation
            ...

        return loss

    def compute_metrics(self, prediction, target):
        return {
            'psnr': calculate_psnr(prediction, target),
            'ssim': calculate_ssim(prediction, target),
            'lpips': calculate_lpips(prediction, target),
        }
```

#### 3.3.4 SegmentationTrainer

```python
class SegmentationTrainer(BaseTrainer):
    """Trainer untuk segmentation task."""

    def compute_loss(self, prediction, target):
        # Binary segmentation: single-channel sigmoid mask.
        prob = torch.sigmoid(prediction)
        bce_loss = F.binary_cross_entropy_with_logits(prediction, target)
        dice_loss = 1 - dice_coefficient(prob, target)
        return 0.5 * bce_loss + 0.5 * dice_loss

    def compute_metrics(self, prediction, target):
        pred_mask = (torch.sigmoid(prediction) > 0.5).float()
        return {
            'iou': calculate_iou(pred_mask, target),
            'pixel_accuracy': calculate_pixel_accuracy(pred_mask, target),
        }
```

---

### 3.4 ONNX Export Specification

#### 3.4.1 Export Pipeline

```python
class ONNXExporter:
    """Export PyTorch model ke ONNX dengan optimasi.

    Steps:
    1. Export model ke ONNX (torch.onnx.export, dynamo=False)
    2. Simplify model (onnx-simplifier)
    3. Validate (ONNX Runtime inference test)
    4. Quantize (optional: INT8 — wasm/CPU only, not the default)
    5. Generate metadata

    The exporter forces the **legacy TorchScript-based exporter** (`dynamo=False`) rather
    than the TorchDynamo path, so the emitted graph uses the classic op set that ONNX
    Runtime Web (WebGPU / WASM EPs) consumes reliably. IO tensors are named `input` / `output`.

    Args:
        model: PyTorch model.
        dummy_input: Example input tensor.
        output_path: Path untuk ONNX file.
        opset_version: ONNX opset version (default 17).
        dynamic_axes: Dict of dynamic axis names.
        quantize: Quantization type ('none' [default], 'int8'). INT8 is wasm/CPU-only.
    """
```

#### 3.4.2 Dynamic Axes Configuration

| Model | Dynamic Axes | Fixed Dimensions |
|-------|-------------|------------------|
| NAFNet | batch, height, width | channels=3 |
| PLKSR | batch, height, width | channels=3 |
| U2Net | none (fully static) | batch=1, channels=3, height=256, width=256 |

> **Frontend tiling validation.** The frontend runs image-op models (NAFNet, PLKSR) on
> **224px tiles with 16px overlap**, so exported graphs must be validated at a **224x224
> input and at least one non-multiple-of-32/64 tile size** (e.g. 224 is not a multiple of
> 64) to confirm dynamic H/W and PixelShuffle -> DepthToSpace behave at arbitrary sizes —
> not only at 256/512. U2Net is exempt (fixed 256x256 input).

#### 3.4.3 Metadata Schema

```json
{
  "model_name": "nafnet_denoise",
  "task": "denoise",
  "architecture": "NAFNet",
  "version": "1.0.0",
  "onnx": {
    "opset_version": 17,
    "input_shape": [1, 3, "H", "W"],
    "output_shape": [1, 3, "H", "W"],
    "dynamic_axes": {
      "input": {"0": "batch", "2": "height", "3": "width"},
      "output": {"0": "batch", "2": "height", "3": "width"}
    }
  },
  "preprocessing": {
    "mean": [0, 0, 0],
    "std": [1, 1, 1],
    "input_range": "[0, 1]",
    "color_space": "RGB"
  },
  "postprocessing": {
    "output_range": "[0, 1]",
    "clip": true
  },
  "performance": {
    "params": 1800000,
    "model_size_mb": 7.2,
    "inference_time_ms": {
      "cpu_256x256": 200,
      "gpu_256x256": 50
    }
  },
  "metrics": {
    "psnr": 35.2,
    "ssim": 0.96
  }
}
```

---

### 3.5 Quantization Specification

**Default deploy is float32.** All model params are tiny (≤~5M), so fp32 ONNX files stay
small (see §5.3) and run on the primary **WebGPU** EP without any quantized-op support gaps.
Quantization is **optional** and **wasm/CPU-only**: the WebGPU EP in ONNX Runtime Web lacks
support for dynamic-int ops (e.g. `DynamicQuantizeLinear` / `MatMulInteger`), so an INT8 model
falls back to the WASM EP and must never be assumed to run on WebGPU. INT8 is therefore never
the default deploy target or the size budget the frontend is sized against — the shipped
artifact is the fp32 `<name>.onnx` unless a wasm-only build explicitly opts in.

#### 3.5.1 Post-Training Quantization (PTQ) — optional, wasm-only

```python
class QuantizationConfig:
    """Configuration untuk optional (wasm/CPU-only) model quantization."""

    method: str = 'dynamic'  # 'dynamic', 'static'
    dtype: str = 'int8'      # 'int8', 'uint8'
    calibration_dataset: Optional[Path] = None
    per_channel: bool = True
    reduce_range: bool = False
```

**Dynamic Quantization (wasm/CPU EP only — NOT WebGPU):**
- Weights di-quantize ke INT8
- Activations di-quantize on-the-fly selama inference
- No calibration dataset required
- Speedup: ~2-3x pada CPU (WASM EP)
- Quality loss: ~0.3-0.5 dB PSNR
- Requires the WASM EP; WebGPU EP cannot execute the dynamic-int ops

**Static Quantization (wasm/CPU EP only):**
- Requires calibration dataset (100-500 samples)
- Weights dan activations di-quantize dengan range yang dihitung
- Speedup: ~3-4x pada CPU (WASM EP)
- Quality loss: ~0.5-1.0 dB PSNR

---

## 4. API Specification

### 4.1 Training API

```bash
# Train denoise model
python -m lumen_ai_engine.scripts.train \
    --config configs/denoise/nafnet_mobile.yaml \
    --gpu 0 \
    --resume experiments/2026-07-20/checkpoint_last.pth

# Train SR model
python -m lumen_ai_engine.scripts.train \
    --config configs/sr/plksr_2x.yaml \
    --gpu 0,1

# Train segmentation model
python -m lumen_ai_engine.scripts.train \
    --config configs/segmentation/u2net.yaml \
    --gpu 0
```

### 4.2 Evaluation API

```bash
# Evaluate model
python -m lumen_ai_engine.scripts.evaluate \
    --checkpoint experiments/2026-07-20/best.pth \
    --config configs/denoise/nafnet_mobile.yaml \
    --output results/eval.json
```

### 4.3 Export API

```bash
# Export ke ONNX
python -m lumen_ai_engine.scripts.export \
    --checkpoint experiments/2026-07-20/best.pth \
    --config configs/denoise/nafnet_mobile.yaml \
    --output public/models/denoise.onnx

# Batch export semua model terbaik
python -m lumen_ai_engine.scripts.export_all \
    --experiments_dir experiments/ \
    --output_dir public/models/
```

**Deploy filenames (contract).** The frontend loads exactly six ONNX files by **fixed
basename** from `public/models/`. Architecture (NAFNet / PLKSR / U2Net) and tier are internal
ids and **never** appear in the filename:

| Feature | Filename | Architecture (internal) |
|---------|----------|-------------------------|
| Denoise | `denoise.onnx` | NAFNet |
| Super-Res 2x | `superres-x2.onnx` | PLKSR (trained/exported per scale) |
| Super-Res 4x | `superres-x4.onnx` | PLKSR (trained/exported per scale) |
| Subject mask | `segment-subject.onnx` | U2Net (sigmoid) |
| Background mask | `segment-background.onnx` | U2Net (sigmoid, inverted subject masks) |
| Sky mask | `segment-sky.onnx` | U2Net (sigmoid, ADE20K sky) |

The shipped artifact is the bare `<name>.onnx` (a quantized model, if any, is promoted to that
same basename). `<name>.metadata.json` is an optional sidecar that the frontend does **not** load.

### 4.4 Benchmark API

```bash
# Benchmark inference speed
python -m lumen_ai_engine.scripts.benchmark \
    --model models/nafnet_denoise.onnx \
    --input_size 512,512 \
    --iterations 100 \
    --device cpu \
    --output benchmark.json
```

---

## 5. Performance Requirements

### 5.1 Training Performance

| Metric | Target |
|--------|--------|
| Training throughput (NAFNet, batch=16) | > 50 images/sec (V100) |
| GPU memory (NAFNet, 512x512) | < 8GB |
| Checkpoint save time | < 5 seconds |
| Resume from checkpoint | < 10 seconds |

### 5.2 Inference Performance (ONNX)

| Model | Device | Input Size | Target Time | Max Memory |
|-------|--------|-----------|-------------|------------|
| NAFNet | CPU | 256x256 | < 300ms | < 200MB |
| NAFNet | iGPU | 256x256 | < 100ms | < 200MB |
| PLKSR 2x | CPU | 256x256 | < 400ms | < 300MB |
| PLKSR 2x | iGPU | 256x256 | < 150ms | < 300MB |
| PLKSR 4x | CPU | 256x256 | < 800ms | < 500MB |
| U2Net | CPU | 256x256 | < 200ms | < 150MB |
| U2Net | iGPU | 256x256 | < 80ms | < 150MB |

> NAFNet/PLKSR run on frontend-supplied tiles (224px, overlap 16), so 256x256 is the
> representative single-inference size; U2Net runs at its fixed 256x256 input.

### 5.3 Model Size Requirements

Sizing is against the **float32 deploy artifact** (the shipped `<name>.onnx`). Params are
tiny, so fp32 files stay well within budget. The INT8 column is informational only for the
optional wasm-only build (§3.5) — it is **not** the default deploy target.

| Tier | Max Size (FP32, deploy default) | INT8 (optional, wasm-only) |
|------|---------------------------------|----------------------------|
| Mobile | 15MB | 5MB |
| Laptop Low | 25MB | 8MB |
| Laptop Mid | 40MB | 12MB |

---

## 6. Security & Privacy

- Dataset harus disimpan di encrypted storage (S3 SSE-KMS)
- Model artifacts di-upload ke private bucket
- No PII dalam training data
- Config files tidak boleh mengandung credentials (gunakan environment variables)

---

## 7. Appendix

### A. Supported ONNX Ops

| Op | NAFNet | PLKSR | U2Net | Notes |
|----|--------|-------|-------|-------|
| Conv | Yes | Yes | Yes | All models |
| ConvTranspose | No | No | No | Not used |
| MaxPool | No | No | Yes | U2Net encoder |
| AveragePool | Yes | Yes | No | Global pooling |
| Reshape | Yes | Yes | Yes | All models |
| Transpose | Yes | Yes | Yes | All models |
| Sigmoid | Yes | Yes | Yes | Activation; U2Net output head (binary mask) |
| Softmax | No | No | No | Removed — segmentation is single-channel sigmoid, not softmax |
| PixelShuffle | No | Yes | No | PLKSR upsampling (exports to DepthToSpace) |
| LayerNormalization | Yes | No | No | NAFNet only — **validate under the WebGPU EP** |

### B. Browser Compatibility Matrix

Execution providers are **`["webgpu", "wasm"]` only** — there is no WebGL EP. WebGPU is the
primary path; WASM is the universal fallback (and the only EP for optional INT8 models).

| Browser | WebGPU | WASM | Notes |
|---------|--------|------|-------|
| Chrome 113+ | Yes | Yes | WebGPU primary |
| Edge 113+ | Yes | Yes | WebGPU primary |
| Firefox 121+ | Partial | Yes | WebGPU experimental -> WASM fallback |
| Safari 17+ | No | Yes | WASM fallback (no WebGPU yet) |
| Safari iOS 17+ | No | Yes | WASM fallback (no WebGPU yet) |
| Chrome Android | Partial | Yes | WebGPU limited -> WASM fallback |

### C. Hardware Target Matrix

| Device | CPU | iGPU | RAM | Target |
|--------|-----|------|-----|--------|
| Laptop Low | Intel i3 / Ryzen 3 | Intel UHD | 8GB | WASM EP |
| Laptop Mid | Intel i5 / Ryzen 5 | Intel Xe / AMD RDNA | 16GB | WebGPU EP |
| iPhone 12+ | A14 Bionic | Apple GPU | 4GB | WASM EP |
| iPhone 15+ | A17 Pro | Apple GPU | 8GB | WASM EP (WebGPU future) |
| Android Mid | Snapdragon 7xx | Adreno | 6GB | WASM EP |
| Android High | Snapdragon 8xx | Adreno | 8GB | WebGPU EP |
