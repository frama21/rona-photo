# TDD.md

## LUMEN Model-Training — Technical Design Document

**Version:** 1.0.0  
**Date:** 2026-07-20  
**Status:** Approved

---

## 1. Design Goals

### 1.1 Primary Goals
1. **Modularity:** Setiap komponen (model, dataset, trainer, exporter) harus independent dan swappable.
2. **Reproducibility:** Training yang sama dijalankan 10x harus menghasilkan model yang identik (deterministic). Enforced via `utils/seed.py::seed_everything` (seeds Python/NumPy/PyTorch + CUDA and sets deterministic flags), called at the start of every entrypoint.
3. **Scalability:** Runs on a single GPU / CPU tanpa code changes.
4. **Production-Ready:** ONNX export yang validated, quantized, dan siap deploy ke web.

### 1.2 Secondary Goals
1. **Developer Experience:** Setup dalam 5 menit, training dalam 1 command.
2. **Observability:** Full visibility ke training progress, metrics, dan system health.
3. **Extensibility:** Tambah model architecture baru dalam < 50 lines of code.

---

## 2. System Architecture

### 2.1 High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        LUMEN Model-Training                     │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │                    CONFIG LAYER                         │    │
│  │  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌───────────────┐  │    │
│  │  │  YAML   │ │  CLI    │ │  Env    │ │  Hydra/Omega  │  │    │
│  │  │  Files  │ │  Args   │ │  Vars   │ │  Conf         │  │    │
│  │  └─────────┘ └─────────┘ └─────────┘ └───────────────┘  │    │
│  └─────────────────────────────────────────────────────────┘    │
│                              │                                  │
│                              ▼                                  │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │                    DATA LAYER                            │   │
│  │  ┌─────────────┐ ┌─────────────┐ ┌───────────────────┐  │   │
│  │  │   Denoise   │ │     SR      │ │   Segmentation    │  │   │
│  │  │   Dataset   │ │   Dataset   │ │     Dataset       │  │   │
│  │  │   Loader    │ │   Loader    │ │     Loader        │  │   │
│  │  └─────────────┘ └─────────────┘ └───────────────────┘  │   │
│  │  ┌───────────────────────────────────────────────────┐  │   │
│  │  │           Augmentation Pipeline                  │  │   │
│  │  │  (Albumentations / torchvision.transforms)       │  │   │
│  │  └───────────────────────────────────────────────────┘  │   │
│  └─────────────────────────────────────────────────────────┘   │
│                              │                                  │
│                              ▼                                  │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │                    MODEL LAYER                           │   │
│  │  ┌─────────────┐ ┌─────────────┐ ┌───────────────────┐  │   │
│  │  │   NAFNet    │ │    PLKSR    │ │      U2Net        │  │   │
│  │  │  (Denoise)  │ │    (SR)     │ │  (Segmentation)   │  │   │
│  │  └─────────────┘ └─────────────┘ └───────────────────┘  │   │
│  │  ┌───────────────────────────────────────────────────┐  │   │
│  │  │         Model Registry (Factory Pattern)         │  │   │
│  │  │  register_model(), create_model(), list_models() │  │   │
│  │  └───────────────────────────────────────────────────┘  │   │
│  └─────────────────────────────────────────────────────────┘   │
│                              │                                  │
│                              ▼                                  │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │                  TRAINING LAYER                          │   │
│  │  ┌─────────────┐ ┌─────────────┐ ┌───────────────────┐  │   │
│  │  │   Denoise   │ │     SR      │ │   Segmentation    │  │   │
│  │  │   Trainer   │ │   Trainer   │ │     Trainer       │  │   │
│  │  └─────────────┘ └─────────────┘ └───────────────────┘  │   │
│  │  ┌───────────────────────────────────────────────────┐  │   │
│  │  │         BaseTrainer (Template Method)            │  │   │
│  │  │  train_epoch() -> validate() -> checkpoint()     │  │   │
│  │  └───────────────────────────────────────────────────┘  │   │
│  └─────────────────────────────────────────────────────────┘   │
│                              │                                  │
│                              ▼                                  │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │                  EXPORT LAYER                            │   │
│  │  ┌─────────────┐ ┌─────────────┐ ┌───────────────────┐  │   │
│  │  │   ONNX      │ │  Quantize   │ │   Validate        │  │   │
│  │  │   Export    │ │  (INT8/FP16)│ │   (ORT Test)      │  │   │
│  │  └─────────────┘ └─────────────┘ └───────────────────┘  │   │
│  │  ┌───────────────────────────────────────────────────┐  │   │
│  │  │         Metadata Generator                        │  │   │
│  │  │  input_shape, output_shape, preprocessing, etc.  │  │   │
│  │  └───────────────────────────────────────────────────┘  │   │
│  └─────────────────────────────────────────────────────────┘   │
│                              │                                  │
│                              ▼                                  │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │                  OBSERVABILITY LAYER                     │   │
│  │  ┌─────────────┐ ┌─────────────┐ ┌───────────────────┐  │   │
│  │  │   WandB /   │ │   Logging   │ │   Checkpoint      │  │   │
│  │  │   MLflow    │ │   (Python)  │ │   Manager         │  │   │
│  │  └─────────────┘ └─────────────┘ └───────────────────┘  │   │
│  └─────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

### 2.2 Component Interaction Diagram

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   Config    │────>│   Factory   │────>│   Model     │
│   (YAML)    │     │   Registry  │     │   (nn.Module)│
└─────────────┘     └─────────────┘     └──────┬──────┘
                                               │
┌─────────────┐     ┌─────────────┐     ┌──────▼──────┐
│   Trainer   │<────│   Dataset   │<────│   Data      │
│   (Loop)    │     │   Factory   │     │   Pipeline  │
└──────┬──────┘     └─────────────┘     └─────────────┘
       │
       ▼
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│  Checkpoint │────>│   ONNX      │────>│  Metadata   │
│  (Best)     │     │   Exporter  │     │  (JSON)     │
└─────────────┘     └─────────────┘     └─────────────┘
```

---

## 3. Detailed Design

### 3.1 Config System Design

**Pattern:** Hydra + OmegaConf untuk hierarchical config dengan override support.

```
configs/
├── base.yaml                    # Config dasar yang di-extend
├── denoise/
│   ├── nafnet_mobile.yaml       # Mobile: width=32, blocks=4
│   ├── nafnet_low.yaml          # Low: width=48, blocks=6
│   └── nafnet_mid.yaml          # Mid: width=64, blocks=8
├── sr/
│   ├── plksr_2x_mobile.yaml
│   ├── plksr_2x_low.yaml
│   ├── plksr_4x_low.yaml
│   └── plksr_4x_mid.yaml
└── segmentation/
    ├── u2net_mobile.yaml
    └── u2net_mid.yaml
```

**Config Inheritance:**
```yaml
# base.yaml
defaults:
  - _self_
  - override hydra/hydra_logging: none
  - override hydra/job_logging: custom

# Training defaults
training:
  batch_size: 16
  num_epochs: 300
  save_interval: 10
  log_interval: 100
  val_interval: 5

optimizer:
  name: adamw
  lr: 0.001
  weight_decay: 0.0001

scheduler:
  name: cosine
  T_max: 300
  eta_min: 0.000001

# Data defaults
data:
  num_workers: 4
  pin_memory: true
  prefetch_factor: 2

# Model defaults
model:
  name: nafnet

# Hardware
hardware:
  device: auto  # auto, cpu, cuda, mps
  mixed_precision: true
  compile: false
```

```yaml
# denoise/nafnet_mobile.yaml
defaults:
  - ../base.yaml
  - _self_

model:
  name: nafnet
  width: 32
  num_blocks: 4
  dw_expand: 2
  ffn_expand: 2

training:
  batch_size: 32
  num_epochs: 300

optimizer:
  lr: 0.001

data:
  train_dir: data/denoise/train
  val_dir: data/denoise/val
  image_size: 256
  noise_type: mixed
  noise_level: [5, 50]
```

**Config Override (CLI):**
```bash
python train.py --config configs/denoise/nafnet_mobile.yaml \
    training.batch_size=64 \
    optimizer.lr=0.0005 \
    model.width=48
```

---

### 3.2 Model Registry Design

**Pattern:** Factory Pattern dengan decorator-based registration.

```python
# src/lumen_ai_engine/models/registry.py
from typing import Type, Dict, Any
import torch.nn as nn
from ..utils.errors import ModelNotFoundError

class ModelRegistry:
    """Central registry untuk model architectures."""

    _models: Dict[str, Type[nn.Module]] = {}
    _metadata: Dict[str, Dict[str, Any]] = {}

    @classmethod
    def register(cls, name: str, **metadata: Any):
        """Decorator untuk register model class beserta metadata-nya (task, tier, dst)."""
        def decorator(model_class: Type[nn.Module]) -> Type[nn.Module]:
            if name in cls._models:
                raise ValueError(f"Model '{name}' already registered")
            cls._models[name] = model_class
            cls._metadata[name] = metadata
            return model_class
        return decorator

    @classmethod
    def create(cls, name: str, **kwargs) -> nn.Module:
        """Create model instance dari config."""
        if name not in cls._models:
            raise ModelNotFoundError(f"Model '{name}' not registered. Available: {list(cls._models.keys())}")
        return cls._models[name](**kwargs)

    @classmethod
    def list_models(cls) -> list:
        """List semua registered models."""
        return list(cls._models.keys())

# Usage in model files:
# src/lumen_ai_engine/models/nafnet.py
from .registry import ModelRegistry

@ModelRegistry.register("nafnet")
class NAFNet(nn.Module):
    def __init__(self, width: int = 64, num_blocks: int = 8, ...):
        ...

# src/lumen_ai_engine/models/plksr.py
@ModelRegistry.register("plksr")
class PLKSR(nn.Module):
    def __init__(self, scale: int = 2, width: int = 64, ...):
        ...

# src/lumen_ai_engine/models/u2net.py
@ModelRegistry.register("u2net")
class U2Net(nn.Module):
    # Binary segmentation: num_classes=1 + SIGMOID, FIXED 256x256 input -> [1,1,256,256].
    # Three separately-trained binary models share this architecture (NOT one 3-class /
    # 512 softmax model): segment-subject, segment-background (trained on inverted subject
    # masks), segment-sky (ADE20K sky). Each exports to its own fixed basename.
    def __init__(self, num_classes: int = 1, ...):
        ...
```

**Error types:**
```python
# src/lumen_ai_engine/utils/errors.py
class ModelNotFoundError(KeyError):
    """Raised by ModelRegistry.create() ketika `name` belum diregister."""
```

---

### 3.3 Data Pipeline Design

**Pattern:** Factory Pattern untuk dataset creation.

> **Preprocessing contract (frontend-matched):** all models consume NCHW, RGB, float32 in **[0,1]** (raw pixel `/255` — **NO** mean/std normalization, **NOT** [-1,1]). Denoise/SR outputs are clamped to [0,1]; segmentation outputs are sigmoid probabilities in [0,1]. Segmentation is **binary** (`num_classes=1` + sigmoid) at a **fixed 256x256** input, shipped as three separately-trained models — `segment-subject`, `segment-background` (inverted subject masks), `segment-sky` (ADE20K sky) — **not** a single 3-class/512 softmax model.

```python
# src/lumen_ai_engine/datasets/factory.py
from typing import Type, Dict
from torch.utils.data import Dataset

class DatasetFactory:
    """Factory untuk membuat dataset instances."""

    _datasets: Dict[str, Type[Dataset]] = {}

    @classmethod
    def register(cls, name: str):
        def decorator(dataset_class: Type[Dataset]):
            cls._datasets[name] = dataset_class
            return dataset_class
        return decorator

    @classmethod
    def create(cls, name: str, **kwargs) -> Dataset:
        if name not in cls._datasets:
            raise ValueError(f"Dataset '{name}' not registered")
        return cls._datasets[name](**kwargs)

# Usage:
# src/lumen_ai_engine/datasets/denoise.py
@DatasetFactory.register("denoise")
class DenoiseDataset(Dataset):
    ...

# src/lumen_ai_engine/datasets/super_resolution.py
@DatasetFactory.register("super_resolution")
class SuperResolutionDataset(Dataset):
    ...

# src/lumen_ai_engine/datasets/segmentation.py
@DatasetFactory.register("segmentation")
class SegmentationDataset(Dataset):
    ...
```

**DataLoader Configuration:**
```python
# src/lumen_ai_engine/data/dataloader.py
from torch.utils.data import DataLoader

def create_dataloader(
    dataset: Dataset,
    batch_size: int,
    num_workers: int = 4,
    pin_memory: bool = True,
    shuffle: bool = True,
    drop_last: bool = True,
) -> DataLoader:
    """Create optimized DataLoader."""
    return DataLoader(
        dataset,
        batch_size=batch_size,
        shuffle=shuffle,
        num_workers=num_workers,
        pin_memory=pin_memory,
        drop_last=drop_last,
        prefetch_factor=2 if num_workers > 0 else None,
        persistent_workers=num_workers > 0,
    )
```

---

### 3.4 Training Loop Design

**Pattern:** Template Method Pattern untuk BaseTrainer.

> **Ownership:** `BaseTrainer.fit()` owns the full epoch → validation → checkpoint loop. A `TrainingEngine`, where present, is a **thin** wrapper: it only wires config → model/dataset/optimizer/trainer and calls `fit()`. It holds no loop logic.

```python
# src/lumen_ai_engine/trainers/base.py
from abc import ABC, abstractmethod
from pathlib import Path
import torch
from torch import nn
from torch.utils.data import DataLoader
from typing import Dict, Any, Optional, Union
import logging

class BaseTrainer(ABC):
    """Base trainer dengan template method pattern."""

    def __init__(
        self,
        model: nn.Module,
        optimizer: torch.optim.Optimizer,
        scheduler: Optional[torch.optim.lr_scheduler._LRScheduler],
        train_loader: DataLoader,
        val_loader: DataLoader,
        device: torch.device,
        config: Dict[str, Any],
        logger: Optional[logging.Logger] = None,
    ):
        self.model = model.to(device)
        self.optimizer = optimizer
        self.scheduler = scheduler
        self.train_loader = train_loader
        self.val_loader = val_loader
        self.device = device
        self.config = config
        self.logger = logger or logging.getLogger(__name__)

        self.current_epoch = 0
        self.global_step = 0
        # Config-driven best-model selection instead of a hard-coded val_loss/min.
        # e.g. denoise & SR -> monitor=val_psnr, mode=max; segmentation -> monitor=val_iou,
        # mode=max. Defaults to val_loss/min.
        self.monitor: str = config.get('monitor', 'val_loss')
        self.monitor_mode: str = config.get('mode', 'min')
        self.best_metric = float('inf') if self.monitor_mode == 'min' else float('-inf')
        self.early_stop_counter = 0

    @abstractmethod
    def compute_loss(self, prediction: torch.Tensor, target: torch.Tensor) -> torch.Tensor:
        """Compute task-specific loss."""
        pass

    @abstractmethod
    def compute_metrics(self, prediction: torch.Tensor, target: torch.Tensor) -> Dict[str, float]:
        """Compute task-specific metrics."""
        pass

    def train_epoch(self) -> Dict[str, float]:
        """Run one training epoch."""
        self.model.train()
        total_loss = 0.0
        num_batches = 0

        for batch_idx, (inputs, targets) in enumerate(self.train_loader):
            inputs = inputs.to(self.device)
            targets = targets.to(self.device)

            # Forward pass
            self.optimizer.zero_grad()
            predictions = self.model(inputs)
            loss = self.compute_loss(predictions, targets)

            # Backward pass
            loss.backward()
            self.optimizer.step()

            total_loss += loss.item()
            num_batches += 1
            self.global_step += 1

            # Logging
            if batch_idx % self.config.get('log_interval', 100) == 0:
                self.logger.info(
                    f"Epoch {self.current_epoch} | Batch {batch_idx}/{len(self.train_loader)} | "
                    f"Loss: {loss.item():.4f}"
                )

        avg_loss = total_loss / num_batches
        return {'train_loss': avg_loss}

    @torch.no_grad()
    def validate(self) -> Dict[str, float]:
        """Run validation."""
        self.model.eval()
        total_loss = 0.0
        all_metrics: Dict[str, list] = {}

        for inputs, targets in self.val_loader:
            inputs = inputs.to(self.device)
            targets = targets.to(self.device)

            predictions = self.model(inputs)
            loss = self.compute_loss(predictions, targets)
            metrics = self.compute_metrics(predictions, targets)

            total_loss += loss.item()
            for key, value in metrics.items():
                all_metrics.setdefault(key, []).append(value)

        # Aggregate metrics
        results = {'val_loss': total_loss / len(self.val_loader)}
        for key, values in all_metrics.items():
            results[f'val_{key}'] = sum(values) / len(values)

        return results

    def save_checkpoint(self, path: Union[str, Path], is_best: bool = False) -> None:
        """Save model checkpoint. Accepts Path atau str."""
        path = Path(path)
        checkpoint = {
            'epoch': self.current_epoch,
            'model_state_dict': self.model.state_dict(),
            'optimizer_state_dict': self.optimizer.state_dict(),
            'scheduler_state_dict': self.scheduler.state_dict() if self.scheduler else None,
            'best_metric': self.best_metric,
            'config': self.config,
        }
        torch.save(checkpoint, path)
        if is_best:
            best_path = path.with_name('checkpoint_best.pth')
            torch.save(checkpoint, best_path)

    def _is_improvement(self, current: float) -> bool:
        """Apakah `current` lebih baik dari best sejauh ini (per monitor_mode)."""
        if self.monitor_mode == 'min':
            return current < self.best_metric
        return current > self.best_metric

    def load_checkpoint(self, path: str) -> None:
        """Load model checkpoint."""
        checkpoint = torch.load(path, map_location=self.device)
        self.model.load_state_dict(checkpoint['model_state_dict'])
        self.optimizer.load_state_dict(checkpoint['optimizer_state_dict'])
        if self.scheduler and checkpoint['scheduler_state_dict']:
            self.scheduler.load_state_dict(checkpoint['scheduler_state_dict'])
        self.current_epoch = checkpoint['epoch']
        self.best_metric = checkpoint['best_metric']

    def fit(self, num_epochs: int) -> None:
        """Full training loop."""
        for epoch in range(self.current_epoch, num_epochs):
            self.current_epoch = epoch

            # Training
            train_results = self.train_epoch()

            # Validation
            if epoch % self.config.get('val_interval', 1) == 0:
                val_results = self.validate()

                # Check best model (config-driven monitor + mode)
                default = float('inf') if self.monitor_mode == 'min' else float('-inf')
                current_metric = val_results.get(self.monitor, default)
                if self._is_improvement(current_metric):
                    self.best_metric = current_metric
                    # save_checkpoint writes both checkpoint_last.pth and its sibling
                    # checkpoint_best.pth (via Path.with_name) when is_best=True.
                    self.save_checkpoint(
                        f"{self.config['output_dir']}/checkpoint_last.pth",
                        is_best=True
                    )
                    self.early_stop_counter = 0
                else:
                    self.early_stop_counter += 1

                # Logging
                self.logger.info(f"Epoch {epoch}: {val_results}")

            # Save checkpoint
            if epoch % self.config.get('save_interval', 10) == 0:
                self.save_checkpoint(
                    f"{self.config['output_dir']}/checkpoint_last.pth"
                )

            # Early stopping
            if self.early_stop_counter >= self.config.get('early_stop_patience', 50):
                self.logger.info(f"Early stopping at epoch {epoch}")
                break

            # Scheduler step
            if self.scheduler:
                self.scheduler.step()
```

---

### 3.5 ONNX Export Design

**Pattern:** Strategy Pattern untuk export strategies.

```python
# src/lumen_ai_engine/exporters/onnx_exporter.py
import torch
import onnx
from pathlib import Path
from typing import Dict, Any, Optional
import json

class ONNXExporter:
    """Export PyTorch model ke ONNX dengan optimasi."""

    def __init__(
        self,
        model: torch.nn.Module,
        dummy_input: torch.Tensor,
        output_path: Path,
        opset_version: int = 17,
        dynamic_axes: Optional[Dict[str, Dict[int, str]]] = None,
    ):
        self.model = model
        self.dummy_input = dummy_input
        self.output_path = output_path
        self.opset_version = opset_version
        self.dynamic_axes = dynamic_axes or {}

    def export(self) -> Path:
        """Export model ke ONNX (legacy TorchScript exporter, opset 17)."""
        self.model.eval()

        # Force the LEGACY TorchScript exporter (dynamo=False). The TorchDynamo
        # path (default on newer torch) emits op/opset patterns that ORT-Web's
        # WebGPU EP does not support; the legacy exporter lowers PixelShuffle ->
        # DepthToSpace (used by the PLKSR SR heads), which WebGPU/wasm handle.
        export_kwargs = dict(
            export_params=True,
            opset_version=self.opset_version,  # 17
            do_constant_folding=True,
            input_names=['input'],
            output_names=['output'],
            dynamic_axes=self.dynamic_axes,
        )
        try:
            torch.onnx.export(
                self.model, self.dummy_input, self.output_path,
                dynamo=False, **export_kwargs,
            )
        except TypeError:
            # Older torch has no `dynamo` kwarg; it is legacy by default.
            torch.onnx.export(
                self.model, self.dummy_input, self.output_path,
                **export_kwargs,
            )

        # Simplify
        self._simplify()

        # Validate
        self._validate()

        return self.output_path

    def _simplify(self) -> None:
        """Simplify ONNX model."""
        try:
            import onnxsim
            model = onnx.load(self.output_path)
            model_simp, check = onnxsim.simplify(model)
            if check:
                onnx.save(model_simp, self.output_path)
        except ImportError:
            pass  # onnx-simplifier not installed

    def _validate(self) -> None:
        """Validate ONNX model against the frontend runtime contract."""
        import onnxruntime as ort
        import numpy as np

        # Check model
        onnx.checker.check_model(self.output_path)

        # Test inference under the frontend EP order: WebGPU first, wasm/CPU fallback
        # (providers=["webgpu","wasm"] in-browser; NO WebGL anywhere). Python ORT
        # exposes CPU (== wasm kernels) and, on a WebGPU-enabled build, the WebGPU EP.
        providers = [p for p in ('WebGpuExecutionProvider', 'CPUExecutionProvider')
                     if p in ort.get_available_providers()] or ['CPUExecutionProvider']
        session = ort.InferenceSession(str(self.output_path), providers=providers)
        input_name = session.get_inputs()[0].name
        output = session.run(None, {input_name: self.dummy_input.numpy()})

        # Compare dengan PyTorch output
        with torch.no_grad():
            pytorch_output = self.model(self.dummy_input)

        diff = torch.abs(torch.tensor(output[0]) - pytorch_output).max().item()
        assert diff < 1e-5, f"ONNX output mismatch: {diff}"

        # The frontend tiles image-op models at 224px (overlap 16), so non-multiple
        # sizes must run. Smoke-test a 224 tile for dynamic-shape models.
        if self.dynamic_axes:
            tile = np.random.rand(1, 3, 224, 224).astype(np.float32)
            session.run(None, {input_name: tile})

    def quantize(self, method: str = 'dynamic') -> Path:
        """Quantize ONNX model. OPTIONAL and wasm/CPU-only.

        The deploy default is float32 (params are tiny -> files are already small).
        INT8 is opt-in because the WebGPU EP lacks dynamic-int op support. When used,
        the quantized file is PROMOTED to the bare `<name>.onnx` basename shipped to
        public/models/ (it does not ship under a `.quantized.onnx` suffix).
        """
        from onnxruntime.quantization import quantize_dynamic, QuantType

        quantized_path = self.output_path.with_suffix('.quantized.onnx')

        if method == 'dynamic':
            quantize_dynamic(
                model_input=self.output_path,
                model_output=quantized_path,
                weight_type=QuantType.QInt8,
            )

        return quantized_path

    def generate_metadata(self, config: Dict[str, Any]) -> Path:
        """Generate metadata JSON sidecar (`<name>.metadata.json`).

        NOTE: this is a build/audit sidecar; the frontend does NOT load it. The
        shipped artifact is the bare `<name>.onnx` alone.
        """
        import onnxruntime as ort

        session = ort.InferenceSession(self.output_path)
        input_meta = session.get_inputs()[0]
        output_meta = session.get_outputs()[0]

        metadata = {
            'model_name': config.get('model_name', 'unknown'),
            'task': config.get('task', 'unknown'),
            'architecture': config.get('architecture', 'unknown'),
            'version': config.get('version', '1.0.0'),
            'onnx': {
                'opset_version': self.opset_version,
                'input_shape': list(input_meta.shape),
                'output_shape': list(output_meta.shape),
                'dynamic_axes': self.dynamic_axes,
            },
            'preprocessing': config.get('preprocessing', {}),
            'postprocessing': config.get('postprocessing', {}),
            'performance': config.get('performance', {}),
            'metrics': config.get('metrics', {}),
        }

        metadata_path = self.output_path.with_suffix('.metadata.json')
        with open(metadata_path, 'w') as f:
            json.dump(metadata, f, indent=2)

        return metadata_path
```

---

### 3.6 Quantization Design

```python
# src/lumen_ai_engine/exporters/quantization.py
from enum import Enum
from pathlib import Path
from typing import Optional

class QuantizationMethod(Enum):
    DYNAMIC = 'dynamic'
    STATIC = 'static'
    QAT = 'qat'

class QuantizationConfig:
    """Configuration untuk quantization."""

    def __init__(
        self,
        method: QuantizationMethod = QuantizationMethod.DYNAMIC,
        dtype: str = 'int8',
        calibration_dataset: Optional[Path] = None,
        per_channel: bool = True,
        reduce_range: bool = False,
    ):
        self.method = method
        self.dtype = dtype
        self.calibration_dataset = calibration_dataset
        self.per_channel = per_channel
        self.reduce_range = reduce_range

class Quantizer:
    """Quantize ONNX model."""

    def __init__(self, config: QuantizationConfig):
        self.config = config

    def quantize(self, model_path: Path, output_path: Path) -> Path:
        """Apply quantization."""
        if self.config.method == QuantizationMethod.DYNAMIC:
            return self._quantize_dynamic(model_path, output_path)
        elif self.config.method == QuantizationMethod.STATIC:
            return self._quantize_static(model_path, output_path)
        else:
            raise NotImplementedError(f"QAT not supported yet")

    def _quantize_dynamic(self, model_path: Path, output_path: Path) -> Path:
        from onnxruntime.quantization import quantize_dynamic, QuantType

        weight_type = QuantType.QInt8 if self.config.dtype == 'int8' else QuantType.QUInt8

        quantize_dynamic(
            model_input=str(model_path),
            model_output=str(output_path),
            weight_type=weight_type,
            per_channel=self.config.per_channel,
            reduce_range=self.config.reduce_range,
            optimize_model=True,
        )

        return output_path

    def _quantize_static(self, model_path: Path, output_path: Path) -> Path:
        from onnxruntime.quantization import quantize_static, CalibrationDataReader

        # Requires calibration dataset
        if not self.config.calibration_dataset:
            raise ValueError("Static quantization requires calibration dataset")

        # Implement calibration data reader
        class ImageCalibrationDataReader(CalibrationDataReader):
            def __init__(self, dataset_path: Path):
                self.dataset_path = dataset_path
                self.iterator = iter(self._load_data())

            def get_next(self):
                try:
                    return next(self.iterator)
                except StopIteration:
                    return None

            def _load_data(self):
                # Load calibration images
                ...

        reader = ImageCalibrationDataReader(self.config.calibration_dataset)

        quantize_static(
            model_input=str(model_path),
            model_output=str(output_path),
            calibration_data_reader=reader,
        )

        return output_path
```

---

### 3.7 Experiment Tracking Design

**Pattern:** Adapter Pattern untuk multiple tracking backends.

```python
# src/lumen_ai_engine/trackers/base.py
from abc import ABC, abstractmethod
from typing import Dict, Any, Optional

class ExperimentTracker(ABC):
    """Base class untuk experiment tracking."""

    @abstractmethod
    def init(self, project: str, name: str, config: Dict[str, Any]) -> None:
        """Initialize tracking session."""
        pass

    @abstractmethod
    def log_metrics(self, metrics: Dict[str, float], step: Optional[int] = None) -> None:
        """Log metrics."""
        pass

    @abstractmethod
    def log_params(self, params: Dict[str, Any]) -> None:
        """Log hyperparameters."""
        pass

    @abstractmethod
    def log_artifact(self, path: str, name: Optional[str] = None) -> None:
        """Log artifact file."""
        pass

    @abstractmethod
    def finish(self) -> None:
        """End tracking session."""
        pass

# src/lumen_ai_engine/trackers/wandb_tracker.py
class WandbTracker(ExperimentTracker):
    """Weights & Biases tracker."""

    def __init__(self):
        self.run = None

    def init(self, project: str, name: str, config: Dict[str, Any]) -> None:
        import wandb
        self.run = wandb.init(project=project, name=name, config=config)

    def log_metrics(self, metrics: Dict[str, float], step: Optional[int] = None) -> None:
        self.run.log(metrics, step=step)

    def log_params(self, params: Dict[str, Any]) -> None:
        self.run.config.update(params)

    def log_artifact(self, path: str, name: Optional[str] = None) -> None:
        artifact = wandb.Artifact(name or 'model', type='model')
        artifact.add_file(path)
        self.run.log_artifact(artifact)

    def finish(self) -> None:
        self.run.finish()

# src/lumen_ai_engine/trackers/mlflow_tracker.py
class MLflowTracker(ExperimentTracker):
    """MLflow tracker."""

    def init(self, project: str, name: str, config: Dict[str, Any]) -> None:
        import mlflow
        mlflow.set_experiment(project)
        mlflow.start_run(run_name=name)
        mlflow.log_params(config)

    def log_metrics(self, metrics: Dict[str, float], step: Optional[int] = None) -> None:
        import mlflow
        for key, value in metrics.items():
            mlflow.log_metric(key, value, step=step)

    def log_params(self, params: Dict[str, Any]) -> None:
        import mlflow
        mlflow.log_params(params)

    def log_artifact(self, path: str, name: Optional[str] = None) -> None:
        import mlflow
        mlflow.log_artifact(path, artifact_path=name)

    def finish(self) -> None:
        import mlflow
        mlflow.end_run()
```

---

### 3.8 Benchmarking Design

```python
# src/lumen_ai_engine/benchmarks/inference_benchmark.py
import time
import torch
import numpy as np
from pathlib import Path
from typing import Dict, List, Tuple
import json

class InferenceBenchmark:
    """Benchmark inference performance."""

    def __init__(
        self,
        model_path: Path,
        input_sizes: List[Tuple[int, int]] = [(256, 256), (512, 512), (1024, 1024)],
        iterations: int = 100,
        warmup: int = 10,
    ):
        self.model_path = model_path
        self.input_sizes = input_sizes
        self.iterations = iterations
        self.warmup = warmup

    def benchmark_pytorch(self, device: torch.device) -> Dict[str, Any]:
        """Benchmark PyTorch model."""
        import onnxruntime as ort

        results = {}
        session = ort.InferenceSession(str(self.model_path))
        input_name = session.get_inputs()[0].name

        for h, w in self.input_sizes:
            dummy_input = np.random.randn(1, 3, h, w).astype(np.float32)

            # Warmup
            for _ in range(self.warmup):
                session.run(None, {input_name: dummy_input})

            # Benchmark
            times = []
            for _ in range(self.iterations):
                start = time.perf_counter()
                session.run(None, {input_name: dummy_input})
                times.append(time.perf_counter() - start)

            results[f'{h}x{w}'] = {
                'mean_ms': np.mean(times) * 1000,
                'std_ms': np.std(times) * 1000,
                'min_ms': np.min(times) * 1000,
                'max_ms': np.max(times) * 1000,
                'p50_ms': np.percentile(times, 50) * 1000,
                'p95_ms': np.percentile(times, 95) * 1000,
                'p99_ms': np.percentile(times, 99) * 1000,
            }

        return results

    def export_report(self, output_path: Path) -> None:
        """Export benchmark report."""
        report = {
            'model': str(self.model_path),
            'input_sizes': self.input_sizes,
            'iterations': self.iterations,
            'results': self.benchmark_pytorch(torch.device('cpu')),
        }

        with open(output_path, 'w') as f:
            json.dump(report, f, indent=2)
```

---

## 4. Data Flow Diagrams

### 4.1 Training Data Flow

```
Raw Images (PNG/JPG)
       |
       v
┌─────────────────┐
│  DataLoader     │
│  - Load         │
│  - Augment      │
│  - Normalize    │
│  - Batch        │
└────────┬────────┘
         |
         v
┌─────────────────┐
│  Model Forward  │
│  - NAFNet/PLKSR │
│  - U2Net        │
└────────┬────────┘
         |
         v
┌─────────────────┐
│  Loss Compute   │
│  - L1/SSIM      │
│  - BCE/Dice     │
└────────┬────────┘
         |
         v
┌─────────────────┐
│  Backward/Step  │
│  - Optimizer    │
│  - Scheduler    │
└────────┬────────┘
         |
         v
┌─────────────────┐
│  Metrics        │
│  - PSNR/SSIM    │
│  - IoU (binary) │
└────────┬────────┘
         |
         v
┌─────────────────┐
│  Logger         │
│  - Console      │
│  - WandB/MLflow │
└─────────────────┘
```

### 4.2 Export Data Flow

```
Trained Model (.pth)
       |
       v
┌─────────────────┐
│  Load Checkpoint│
│  - Weights      │
│  - Config       │
└────────┬────────┘
         |
         v
┌─────────────────┐
│  torch.onnx     │
│  .export()      │
└────────┬────────┘
         |
         v
┌─────────────────┐
│  onnx-simplify  │
│  - Remove dead  │
│  - Fuse ops     │
└────────┬────────┘
         |
         v
┌─────────────────┐
│  Validate       │
│  - ONNX checker │
│  - ORT inference│
│  - Compare PT   │
└────────┬────────┘
         |
         v
┌─────────────────┐
│  Quantize (opt) │
│  - Dynamic INT8 │
│  - wasm/CPU only│
└────────┬────────┘
         |
         v
┌─────────────────┐
│  Generate       │
│  Metadata JSON  │
└────────┬────────┘
         |
         v
┌────────────────────────────────┐
│  Output -> public/models/       │
│  Six FIXED bare basenames:      │
│    denoise.onnx                 │
│    superres-x2.onnx             │
│    superres-x4.onnx             │
│    segment-subject.onnx         │
│    segment-background.onnx      │
│    segment-sky.onnx             │
│  Deploy float32; INT8 optional  │
│  (wasm/CPU), promoted to the    │
│  same bare basename.            │
│  <name>.metadata.json = sidecar │
│  (frontend does NOT load it)    │
└────────────────────────────────┘
```

---

## 5. Error Handling Strategy

### 5.1 Error Categories

| Category | Examples | Handling |
|----------|----------|----------|
| **Config Errors** | Invalid YAML, missing keys | Validate at startup, raise with context |
| **Data Errors** | Missing files, corrupt images | Skip batch, log warning, continue training |
| **Model Errors** | OOM, NaN loss | Gradient clipping, reduce batch size, checkpoint |
| **Export Errors** | Unsupported ops, shape mismatch | Fallback opset, manual op replacement |
| **System Errors** | Disk full, network timeout | Retry with backoff, alert operator |

### 5.2 Error Recovery

```python
# src/lumen_ai_engine/utils/error_handling.py
from typing import Callable, Any
import logging
import time

logger = logging.getLogger(__name__)

def retry_with_backoff(
    func: Callable,
    max_retries: int = 3,
    base_delay: float = 1.0,
    exceptions: tuple = (Exception,),
) -> Any:
    """Retry function dengan exponential backoff."""
    for attempt in range(max_retries):
        try:
            return func()
        except exceptions as e:
            if attempt == max_retries - 1:
                raise
            delay = base_delay * (2 ** attempt)
            logger.warning(f"Attempt {attempt + 1} failed: {e}. Retrying in {delay}s...")
            time.sleep(delay)

def safe_train_step(batch, model, optimizer, scaler=None):
    """Safe training step dengan NaN detection."""
    try:
        if scaler:
            with torch.cuda.amp.autocast():
                loss = model(batch)
            scaler.scale(loss).backward()
            scaler.step(optimizer)
            scaler.update()
        else:
            loss = model(batch)
            loss.backward()
            optimizer.step()

        # NaN detection
        if torch.isnan(loss) or torch.isinf(loss):
            logger.error(f"NaN/Inf loss detected: {loss.item()}")
            return None

        return loss.item()

    except RuntimeError as e:
        if "out of memory" in str(e):
            logger.error("OOM error. Clearing cache...")
            torch.cuda.empty_cache()
            return None
        raise
```

---

## 6. Testing Strategy

### 6.1 Test Pyramid

```
         ┌─────────┐
         │  E2E    │  <- 5% (Full pipeline)
         │  Tests  │
         ├─────────┤
         │Integration│ <- 15% (Component interaction)
         │  Tests  │
         ├─────────┤
         │  Unit   │ <- 80% (Functions, classes)
         │  Tests  │
         └─────────┘
```

### 6.2 Test Categories

| Category | Scope | Tools | Coverage Target |
|----------|-------|-------|-----------------|
| **Unit Tests** | Individual functions/classes | pytest, unittest | 80% |
| **Integration Tests** | Component interaction | pytest | 60% |
| **Model Tests** | Forward pass, shape, export | pytest | 90% |
| **Regression Tests** | Metrics consistency | pytest | 100% |
| **E2E Tests** | Full training pipeline | pytest, CI | 50% |

### 6.3 Key Test Cases

**Reproducibility utility (referenced by the reproducibility requirement/test):**

```python
# src/lumen_ai_engine/utils/seed.py
import os
import random
import numpy as np
import torch

def seed_everything(seed: int = 42, deterministic: bool = True) -> None:
    """Seed all RNGs untuk deterministic, reproducible runs."""
    os.environ['PYTHONHASHSEED'] = str(seed)
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    torch.cuda.manual_seed_all(seed)
    if deterministic:
        torch.backends.cudnn.deterministic = True
        torch.backends.cudnn.benchmark = False
        torch.use_deterministic_algorithms(True, warn_only=True)
```

```python
# tests/models/test_nafnet.py
import torch
import pytest
from lumen_ai_engine.models.nafnet import NAFNet

class TestNAFNet:
    """Test suite untuk NAFNet."""

    @pytest.fixture
    def model(self):
        return NAFNet(width=32, num_blocks=4)

    def test_forward_shape(self, model):
        """Test output shape sama dengan input."""
        x = torch.randn(2, 3, 256, 256)
        y = model(x)
        assert y.shape == x.shape

    def test_parameter_count(self, model):
        """Test parameter count sesuai spec."""
        params = sum(p.numel() for p in model.parameters())
        assert params < 1_000_000  # Mobile: < 1M

    def test_onnx_export(self, model, tmp_path):
        """Test ONNX export berhasil."""
        dummy_input = torch.randn(1, 3, 256, 256)
        onnx_path = tmp_path / 'model.onnx'

        torch.onnx.export(
            model, dummy_input, onnx_path,
            opset_version=17,
            input_names=['input'],
            output_names=['output'],
            dynamic_axes={
                'input': {0: 'batch', 2: 'height', 3: 'width'},
                'output': {0: 'batch', 2: 'height', 3: 'width'},
            },
        )

        import onnx
        onnx_model = onnx.load(onnx_path)
        onnx.checker.check_model(onnx_model)

    def test_reproducibility(self, model):
        """Test deterministic output."""
        from lumen_ai_engine.utils.seed import seed_everything
        seed_everything(42)
        x = torch.randn(1, 3, 64, 64)

        model.eval()
        with torch.no_grad():
            out1 = model(x)
            out2 = model(x)

        assert torch.allclose(out1, out2)

# tests/trainers/test_base_trainer.py
class TestBaseTrainer:
    """Test suite untuk BaseTrainer."""

    def test_checkpoint_save_load(self, trainer, tmp_path):
        """Test checkpoint save dan load."""
        checkpoint_path = tmp_path / 'checkpoint.pth'
        trainer.save_checkpoint(str(checkpoint_path))

        # Modify model
        for param in trainer.model.parameters():
            param.data += 1.0

        # Load checkpoint
        trainer.load_checkpoint(str(checkpoint_path))

        # Verify restored
        # ...

    def test_early_stopping(self, trainer):
        """Test early stopping trigger."""
        trainer.config['early_stop_patience'] = 2
        trainer.best_metric = 1.0
        trainer.early_stop_counter = 2

        # Simulate validation with worse metric
        # ...
```

---

## 7. Deployment Architecture

### 7.1 Docker Setup

```dockerfile
# docker/Dockerfile
FROM pytorch/pytorch:2.1.0-cuda11.8-cudnn8-runtime

WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y \
    git \
    libglib2.0-0 \
    libsm6 \
    libxext6 \
    libxrender-dev \
    libgomp1 \
    && rm -rf /var/lib/apt/lists/*

# Install Python dependencies
COPY pyproject.toml .
RUN pip install --no-cache-dir -e ".[dev]"

# Copy source code
COPY src/ ./src/
COPY configs/ ./configs/

# Set environment
ENV PYTHONPATH=/app/src
ENV TORCH_HOME=/app/.cache/torch

ENTRYPOINT ["python", "-m", "lumen_ai_engine.scripts.train"]
```

---

## 8. Performance Optimization

### 8.1 Training Optimizations

| Technique | Implementation | Expected Gain |
|-----------|---------------|---------------|
| **Mixed Precision (AMP)** | `torch.cuda.amp` | 2-3x speedup |
| **Gradient Accumulation** | Accumulate over N steps | Larger effective batch |
| **DataLoader Workers** | `num_workers=4+` | Remove CPU bottleneck |
| **Pin Memory** | `pin_memory=True` | Faster GPU transfer |
| **Compile Model** | `torch.compile()` | 10-30% speedup (PyTorch 2.0+) |

### 8.2 Inference Optimizations

| Technique | Implementation | Expected Gain |
|-----------|---------------|---------------|
| **ONNX Simplification** | `onnxsim.simplify()` | Smaller model, faster |
| **Dynamic Quantization** | `quantize_dynamic()` | 2-3x CPU speedup |
| **Static Quantization** | `quantize_static()` | 3-4x CPU speedup |
| **Operator Fusion** | ONNX Runtime graph optimization | 10-20% speedup |
| **Batch Processing** | Process multiple images | Better throughput |

---

## 9. Appendix

### A. Technology Stack

| Layer | Technology | Version |
|-------|-----------|---------|
| Framework | PyTorch | 2.1.0+ |
| Config | Hydra + OmegaConf | 1.3+ |
| Data | Albumentations | 1.3+ |
| Tracking | Weights & Biases / MLflow | Latest |
| Export | ONNX + ONNX Runtime | 1.16+ |
| Quantization | ONNX Runtime Quantization | 1.16+ |
| Testing | pytest + coverage | 7.0+ |
| Linting | ruff + mypy | Latest |
| Container | Docker | 24.0+ |

### B. Directory Structure (Complete)

```
lumen_ai_engine/
├── README.md
├── LICENSE
├── Makefile
├── pyproject.toml
├── setup.py
├── .gitignore
├── .dockerignore
├── configs/
│   ├── base.yaml
│   ├── denoise/
│   │   ├── nafnet_mobile.yaml
│   │   ├── nafnet_low.yaml
│   │   └── nafnet_mid.yaml
│   ├── sr/
│   │   ├── plksr_2x_mobile.yaml
│   │   ├── plksr_2x_low.yaml
│   │   ├── plksr_4x_low.yaml
│   │   └── plksr_4x_mid.yaml
│   └── segmentation/
│       ├── u2net_mobile.yaml
│       └── u2net_mid.yaml
├── docker/
│   ├── Dockerfile
│   ├── Dockerfile.dev
│   └── docker-compose.yml
├── docs/
│   ├── index.md
│   ├── quickstart.md
│   ├── training.md
│   ├── export.md
│   └── api/
├── src/
│   └── lumen_ai_engine/
│       ├── __init__.py
│       ├── __version__.py
│       ├── models/
│       │   ├── __init__.py
│       │   ├── registry.py
│       │   ├── nafnet.py
│       │   ├── plksr.py
│       │   ├── u2net.py
│       │   └── layers/
│       │       ├── __init__.py
│       │       ├── simple_gate.py
│       │       ├── pixel_attention.py
│       │       └── conv_blocks.py
│       ├── datasets/
│       │   ├── __init__.py
│       │   ├── factory.py
│       │   ├── denoise.py
│       │   ├── super_resolution.py
│       │   └── segmentation.py
│       ├── trainers/
│       │   ├── __init__.py
│       │   ├── base.py
│       │   ├── denoise.py
│       │   ├── super_resolution.py
│       │   └── segmentation.py
│       ├── exporters/
│       │   ├── __init__.py
│       │   ├── onnx_exporter.py
│       │   └── quantization.py
│       ├── trackers/
│       │   ├── __init__.py
│       │   ├── base.py
│       │   ├── wandb_tracker.py
│       │   └── mlflow_tracker.py
│       ├── benchmarks/
│       │   ├── __init__.py
│       │   └── inference_benchmark.py
│       ├── utils/
│       │   ├── __init__.py
│       │   ├── image.py
│       │   ├── metrics.py
│       │   ├── logging.py
│       │   ├── checkpoint.py
│       │   ├── seed.py
│       │   ├── errors.py
│       │   └── error_handling.py
│       └── scripts/
│           ├── __init__.py
│           ├── train.py
│           ├── evaluate.py
│           ├── export.py
│           ├── export_all.py
│           └── benchmark.py
├── tests/
│   ├── conftest.py
│   ├── models/
│   │   ├── test_nafnet.py
│   │   ├── test_plksr.py
│   │   └── test_u2net.py
│   ├── datasets/
│   │   ├── test_denoise.py
│   │   ├── test_super_resolution.py
│   │   └── test_segmentation.py
│   ├── trainers/
│   │   └── test_base_trainer.py
│   ├── exporters/
│   │   └── test_onnx_exporter.py
│   └── utils/
│       └── test_metrics.py
├── experiments/          # Gitignored
│   └── .gitkeep
└── models/               # Gitignored
    └── .gitkeep
```

### C. ADR Template

```markdown
# ADR-XXX: [Title]

**Date:** YYYY-MM-DD
**Status:** Proposed / Accepted / Deprecated / Superseded
**Deciders:** [Names]

## Context
[What is the issue that we're seeing?]

## Decision
[What is the change that we're proposing or have agreed to implement?]

## Consequences
[What becomes easier or more difficult to do?]

## Alternatives Considered
[What other options were considered and why were they rejected?]

## References
[Links to relevant resources]
```
