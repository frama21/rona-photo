# ARCHITECTURE.md

## LUMEN Model-Training — System Architecture

**Version:** 1.0.0  
**Date:** 2026-07-20  
**Status:** Approved

---

## 1. System Overview

LUMEN Model-Training adalah framework training berbasis PyTorch yang dirancang untuk menghasilkan model ONNX optimal untuk web-based image enhancement application. Framework ini mengadopsi **layered architecture** dengan **dependency injection** dan **factory pattern** untuk memastikan modularity, testability, dan extensibility.

---

## 2. Architectural Patterns

### 2.1 Primary Patterns

| Pattern | Usage | Rationale |
|---------|-------|-----------|
| **Layered Architecture** | System organization | Separation of concerns, maintainability |
| **Factory Pattern** | Model/Dataset/Trainer creation | Decoupled instantiation, easy extension |
| **Template Method** | BaseTrainer | Common training loop, task-specific overrides |
| **Strategy Pattern** | Export strategies, quantization | Swappable algorithms |
| **Adapter Pattern** | Experiment trackers | Multiple backends (WandB, MLflow) |
| **Dependency Injection** | Trainer initialization | Testability, loose coupling |
| **Registry Pattern** | Model/Dataset registration | Plugin-like extensibility |

### 2.2 Secondary Patterns

| Pattern | Usage | Rationale |
|---------|-------|-----------|
| **Singleton** | Logger, Config | Single instance across application |
| **Observer** | Metrics logging | Decoupled event handling |
| **Command** | CLI scripts | Encapsulated operations |
| **Builder** | Config construction | Step-by-step config assembly |

---

## 3. System Architecture Diagrams

### 3.1 Context Diagram (C4 Level 1)

```
┌─────────────────────────────────────────────────────────────────┐
│                         External Systems                        │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────────┐ │
│  │   Dataset   │  │   Cloud     │  │   Frontend Web App      │ │
│  │   Storage   │  │   Storage   │  │   (ONNX Runtime Web)    │ │
│  │   (S3/GCS)  │  │   (S3/GCS)  │  │                         │ │
│  └──────┬──────┘  └──────┬──────┘  └──────────┬──────────────┘ │
└─────────┼────────────────┼────────────────────┼────────────────┘
          │                │                    │
          │                │                    │
          ▼                ▼                    ▼
┌─────────────────────────────────────────────────────────────────┐
│                    LUMEN Model-Training                         │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │  AI Engineer / ML Engineer / DevOps                     │    │
│  │  (Users of the framework)                               │    │
│  └─────────────────────────────────────────────────────────┘    │
│                                                                 │
│  Responsibilities:                                              │
│  - Train models (Denoise, SR, Segmentation)                     │
│  - Export to ONNX with quantization                             │
│  - Benchmark and validate                                       │
│  - Deploy models to cloud storage                               │
└─────────────────────────────────────────────────────────────────┘
```

### 3.2 Container Diagram (C4 Level 2)

```
┌────────────────────────────────────────────────────────────────┐
│                    LUMEN Model-Training                        │
│                                                                │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │   CLI Scripts   │  │   Training      │  │   Export        │ │
│  │   (train.py)    │  │   Pipeline      │  │   Pipeline      │ │
│  │   (export.py)   │  │   (PyTorch)     │  │   (ONNX)        │ │
│  │   (eval.py)     │  │                 │  │                 │ │
│  └────────┬────────┘  └────────┬────────┘  └────────┬────────┘ │
│           │                    │                    │          │
│           └────────────────────┼────────────────────┘          │
│                                │                               │
│                                ▼                               │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │              Core Framework (Python Package)            │   │
│  │  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌───────────────┐  │   │
│  │  │ Config  │ │  Data   │ │  Model  │ │   Training    │  │   │
│  │  │ System  │ │ Pipeline│ │ Registry│ │   Engine      │  │   │
│  │  └─────────┘ └─────────┘ └─────────┘ └───────────────┘  │   │
│  │  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌───────────────┐  │   │
│  │  │  ONNX   │ │Quantize │ │Benchmark│ │   Tracking    │  │   │
│  │  │ Export  │ │ Engine  │ │ Engine  │ │   (WandB)     │  │   │
│  │  └─────────┘ └─────────┘ └─────────┘ └───────────────┘  │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                │                               │
│                                ▼                               │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │              Storage Layer                              │  │
│  │  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌───────────────┐  │   │
│  │  │ Local   │ │  S3     │ │  GCS    │ │   Artifact    │  │   │
│  │  │ Files   │ │  Bucket │ │  Bucket │ │   Registry    │  │   │
│  │  └─────────┘ └─────────┘ └─────────┘ └───────────────┘  │   │
│  └─────────────────────────────────────────────────────────┘   │
└────────────────────────────────────────────────────────────────┘
```

### 3.3 Component Diagram (C4 Level 3)

```
┌─────────────────────────────────────────────────────────────────┐
│                    CORE FRAMEWORK                                │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │  CONFIG SYSTEM (Hydra + OmegaConf)                       │   │
│  │  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌───────────────┐  │   │
│  │  │  Base   │ │  Task   │ │  Device │ │   Override    │  │   │
│  │  │  Config │ │  Config │ │  Config │ │   (CLI/Env)   │  │   │
│  │  └─────────┘ └─────────┘ └─────────┘ └───────────────┘  │   │
│  └─────────────────────────────────────────────────────────┘   │
│                              │                                  │
│                              ▼                                  │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │  DATA PIPELINE                                           │   │
│  │  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌───────────────┐  │   │
│  │  │ Dataset │ │  Data   │ │Transform│ │   Collate     │  │   │
│  │  │ Factory │ │  Loader │ │ Pipeline│ │   Function    │  │   │
│  │  └─────────┘ └─────────┘ └─────────┘ └───────────────┘  │   │
│  └─────────────────────────────────────────────────────────┘   │
│                              │                                  │
│                              ▼                                  │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │  MODEL REGISTRY (Factory Pattern)                        │   │
│  │  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌───────────────┐  │   │
│  │  │ NAFNet  │ │  PLKSR  │ │  U2Net  │ │  Future       │  │   │
│  │  │Register │ │Register │ │Register │ │  Models...     │  │   │
│  │  └─────────┘ └─────────┘ └─────────┘ └───────────────┘  │   │
│  └─────────────────────────────────────────────────────────┘   │
│                              │                                  │
│                              ▼                                  │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │  TRAINING ENGINE (Template Method)                       │   │
│  │  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌───────────────┐  │   │
│  │  │  Base   │ │ Denoise │ │    SR   │ │Segmentation   │  │   │
│  │  │Trainer  │ │Trainer  │ │Trainer  │ │   Trainer     │  │   │
│  │  │(Abstract│ │(Concrete│ │(Concrete│ │  (Concrete)   │  │   │
│  │  └─────────┘ └─────────┘ └─────────┘ └───────────────┘  │   │
│  └─────────────────────────────────────────────────────────┘   │
│                              │                                  │
│                              ▼                                  │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │  EXPORT PIPELINE (Strategy Pattern)                      │   │
│  │  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌───────────────┐  │   │
│  │  │  ONNX   │ │Simplify │ │Quantize │ │   Validate    │  │   │
│  │  │ Export  │ │  Model  │ │ (INT8)  │ │   (ORT Test)  │  │   │
│  │  └─────────┘ └─────────┘ └─────────┘ └───────────────┘  │   │
│  └─────────────────────────────────────────────────────────┘   │
│                              │                                  │
│                              ▼                                  │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │  OBSERVABILITY (Adapter Pattern)                         │   │
│  │  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌───────────────┐  │   │
│  │  │  WandB  │ │  MLflow │ │  Tensor │ │   Local       │  │   │
│  │  │ Tracker │ │ Tracker │ │  Board  │ │   Logger      │  │   │
│  │  └─────────┘ └─────────┘ └─────────┘ └───────────────┘  │   │
│  └─────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

---

## 4. Component Details

### 4.1 Config System

**Responsibility:** Mengelola konfigurasi hierarchical dengan override support.

**Key Classes:**
```python
class ConfigManager:
    """Manages hierarchical configuration.

    IMPORTANT: configs use Hydra `defaults:` composition (e.g. a task config
    lists `defaults: [base, _self_]`). A plain `OmegaConf.load(config_path)`
    reads only that single file and SILENTLY DROPS every block contributed by
    the `defaults:` list — base/device/optimizer would go missing. We therefore
    resolve composition through Hydra's `compose` API so `defaults:` is honored.
    """

    def __init__(self, config_path: Path, overrides: Optional[List[str]] = None):
        # Resolve `defaults:` composition via Hydra's compose API. The alternative
        # (explicitly loading each base file and deep-merging with OmegaConf.merge)
        # is acceptable, but it must replicate the same defaults-list ordering.
        from hydra import compose, initialize_config_dir

        config_dir = str(Path(config_path).parent.resolve())
        config_name = Path(config_path).stem
        with initialize_config_dir(version_base=None, config_dir=config_dir):
            self.config = compose(config_name=config_name, overrides=overrides or [])

    def get(self, key: str, default: Any = None) -> Any:
        """Get config value dengan dot notation."""
        return OmegaConf.select(self.config, key, default=default)

    def validate(self) -> bool:
        """Validate config completeness."""
        required_keys = ['model', 'training', 'data', 'optimizer']
        return all(self.get(key) is not None for key in required_keys)
```

**Config Resolution Order:**
1. Base config (`configs/base.yaml`)
2. Task config (`configs/denoise/nafnet_mobile.yaml`)
3. Environment variables
4. CLI overrides (`training.batch_size=64`)

### 4.2 Data Pipeline

**Responsibility:** Memuat, meng-augment, dan membatch data untuk training.

**Key Classes:**
```python
class DataPipeline:
    """Orchestrates data loading and preprocessing."""

    def __init__(self, config: Dict[str, Any]):
        self.config = config
        self.transform = self._build_transform()

    def _build_transform(self) -> Callable:
        """Build augmentation pipeline."""
        # NOTE: models train & serve on raw [0,1] RGB (frontend feeds pixel/255,
        # NCHW float32, NO mean/std, NOT [-1,1]). ToTensorV2 already yields [0,1];
        # do NOT insert A.Normalize here. If a normalize step is ever required for
        # an experiment, it MUST be identity (mean=0.0, std=1.0) to preserve [0,1].
        return A.Compose([
            A.RandomCrop(self.config['image_size'], self.config['image_size']),
            A.HorizontalFlip(p=0.5),
            A.RandomRotate90(p=0.5),
            ToTensorV2(),
        ])

    def create_dataloader(self, split: str) -> DataLoader:
        """Create dataloader for split."""
        dataset = DatasetFactory.create(
            self.config['dataset_name'],
            root=self.config[f'{split}_dir'],
            transform=self.transform,
        )
        return DataLoader(
            dataset,
            batch_size=self.config['batch_size'],
            shuffle=(split == 'train'),
            num_workers=self.config['num_workers'],
            pin_memory=self.config['pin_memory'],
        )
```

### 4.3 Model Registry

**Responsibility:** Mendaftarkan dan membuat model instances secara dinamis.

**Key Classes:**
```python
class ModelRegistry:
    """Central registry for model architectures."""

    _models: Dict[str, Type[nn.Module]] = {}
    _metadata: Dict[str, Dict[str, Any]] = {}

    @classmethod
    def register(cls, name: str, **metadata):
        def decorator(model_class: Type[nn.Module]):
            cls._models[name] = model_class
            cls._metadata[name] = metadata
            return model_class
        return decorator

    @classmethod
    def create(cls, name: str, **kwargs) -> nn.Module:
        if name not in cls._models:
            raise ModelNotFoundError(f"Model '{name}' not found. Available: {cls.list_models()}")
        return cls._models[name](**kwargs)

    @classmethod
    def get_metadata(cls, name: str) -> Dict[str, Any]:
        return cls._metadata.get(name, {})
```

### 4.4 Training Engine

**Responsibility:** Menjalankan training loop dengan logging, checkpointing, dan validation.

**Key Classes:**

`TrainingEngine` is a **thin wiring layer**: it builds the trainer and tracker,
opens/closes the tracker run, and delegates to `BaseTrainer.fit`. The epoch loop,
validation cadence, and checkpointing live in `BaseTrainer.fit` (Template Method) —
`TrainingEngine` must NOT re-implement them.

```python
class TrainingEngine:
    """Thin wiring layer around BaseTrainer.fit — no training loop lives here."""

    def __init__(
        self,
        trainer: BaseTrainer,
        tracker: Optional[ExperimentTracker] = None,
        checkpoint_dir: Path = Path('./checkpoints'),
    ):
        self.trainer = trainer
        self.tracker = tracker
        self.checkpoint_dir = checkpoint_dir
        self.checkpoint_dir.mkdir(parents=True, exist_ok=True)

    def run(self, num_epochs: int) -> Dict[str, Any]:
        """Wire up tracking, then hand control to BaseTrainer.fit."""
        if self.tracker:
            self.tracker.init(
                project='lumen-ai-engine',
                name=self.trainer.config.get('experiment_name', 'default'),
                config=self.trainer.config,
            )
        try:
            # BaseTrainer.fit owns the epoch/val/checkpoint loop; the engine only
            # passes wiring (epochs, checkpoint dir, tracker) into it.
            return self.trainer.fit(
                num_epochs=num_epochs,
                checkpoint_dir=self.checkpoint_dir,
                tracker=self.tracker,
            )
        finally:
            if self.tracker:
                self.tracker.finish()
```

The epoch/validation/checkpoint loop lives in `BaseTrainer.fit`. Its
`save_checkpoint` derives the "best" path **structurally** from the given path
(sibling filename), not by string-replacing substrings like `'last'`→`'best'`
(which breaks whenever the filename doesn't contain that token):

```python
def save_checkpoint(self, path: Union[str, Path], is_best: bool = False) -> None:
    """Persist checkpoint; on improvement also write checkpoint_best.pth alongside."""
    path = Path(path)                       # accept Path | str
    torch.save(self._checkpoint_state(), path)
    if is_best:
        best_path = path.with_name('checkpoint_best.pth')  # structural sibling
        torch.save(self._checkpoint_state(), best_path)
```

### 4.5 Export Pipeline

**Responsibility:** Mengekspor model ke ONNX dengan optimasi dan validasi.

**Key Classes:**
```python
class ExportPipeline:
    """Pipeline untuk export model ke ONNX."""

    def __init__(self, config: ExportConfig):
        self.config = config
        # ValidateStep gates the fp32 export against a tight 1e-5 tolerance vs. the
        # PyTorch reference. QuantizeStep is OPTIONAL (INT8, wasm/CPU-only — the
        # WebGPU EP lacks dynamic-int op support, so INT8 is never the default
        # deploy target). When it runs it changes numerics, so the fp32 gate does
        # NOT apply to it: ValidateQuantizedStep re-validates the quantized graph
        # against its own, looser tolerance. Steps self-skip via should_run().
        self.steps = [
            ONNXExportStep(),
            SimplifyStep(),
            ValidateStep(),               # fp32 export, strict 1e-5 tolerance
            QuantizeStep(),               # optional INT8 (wasm/CPU only)
            ValidateQuantizedStep(),      # runs only if quantized; looser tolerance
            MetadataStep(),
        ]

    def run(self, model: nn.Module, output_dir: Path) -> List[Path]:
        """Run full export pipeline."""
        artifacts = []
        state = {'model': model, 'config': self.config}

        for step in self.steps:
            if step.should_run(state):
                result = step.execute(state)
                artifacts.extend(result.get('artifacts', []))
                state.update(result.get('state', {}))

        return artifacts
```

---

## 5. Data Flow

### 5.1 Training Data Flow

```
┌─────────────┐
│   Config    │
│   (YAML)    │
└──────┬──────┘
       │
       ▼
┌─────────────────┐     ┌─────────────────┐
│  ConfigManager  │────>│  Validation     │
│  (Load + Merge) │     │  (Check keys)   │
└─────────────────┘     └─────────────────┘
       │
       ▼
┌─────────────────┐     ┌─────────────────┐
│  ModelRegistry  │────>│  Model Instance │
│  (Create model) │     │  (nn.Module)    │
└─────────────────┘     └─────────────────┘
       │
       ▼
┌─────────────────┐     ┌─────────────────┐
│ DatasetFactory  │────>│  DataLoader     │
│  (Create data)  │     │  (Batch + Aug)  │
└─────────────────┘     └─────────────────┘
       │
       ▼
┌─────────────────┐     ┌─────────────────┐
│  BaseTrainer    │────>│  Training Loop  │
│  (Setup loop)   │     │  (Epoch/Batch)  │
└─────────────────┘     └─────────────────┘
       │
       ▼
┌─────────────────┐     ┌─────────────────┐
│  Experiment     │────>│  Metrics +      │
│  Tracker        │     │  Artifacts      │
└─────────────────┘     └─────────────────┘
```

### 5.2 Export Data Flow

```
┌─────────────┐
│  Checkpoint │
│  (.pth)     │
└──────┬──────┘
       │
       ▼
┌─────────────────┐     ┌─────────────────┐
│  Load Model     │────>│  Eval Mode      │
│  + Weights      │     │  (model.eval()) │
└─────────────────┘     └─────────────────┘
       │
       ▼
┌─────────────────┐     ┌─────────────────┐
│  torch.onnx     │────>│  ONNX Model     │
│  .export()      │     │  (Raw)          │
└─────────────────┘     └─────────────────┘
       │
       ▼
┌─────────────────┐     ┌─────────────────┐
│  onnx-simplify  │────>│  ONNX Model     │
│  (Optimize)   │     │  (Simplified)   │
└─────────────────┘     └─────────────────┘
       │
       ▼
┌─────────────────┐     ┌─────────────────┐
│  ONNX Runtime   │────>│  Validation     │
│  Inference Test │     │  (Pass/Fail)    │
└─────────────────┘     └─────────────────┘
       │
       ▼
┌─────────────────┐     ┌─────────────────┐
│  Quantization   │────>│  Quantized      │
│  (Dynamic INT8) │     │  Model          │
└─────────────────┘     └─────────────────┘
       │
       ▼
┌─────────────────┐     ┌─────────────────┐
│  Metadata       │────>│  metadata.json  │
│  Generator      │     │  (Frontend spec)│
└─────────────────┘     └─────────────────┘
```

---

## 6. Technology Decisions

### 6.1 Why PyTorch?

| Criteria | PyTorch | TensorFlow | JAX |
|----------|---------|------------|-----|
| **Ecosystem** | Excellent | Good | Growing |
| **Dynamic Graph** | Native | Eager mode | Native |
| **ONNX Export** | Mature | Good | Limited |
| **Community** | Large | Large | Research-focused |
| **Debugging** | Excellent | Good | Good |
| **Production** | TorchServe | TF Serving | Limited |

**Decision:** PyTorch karena dynamic graph untuk research flexibility, mature ONNX export, dan largest community untuk image restoration.

### 6.2 Why Hydra + OmegaConf?

| Criteria | Hydra | Argparse | ConfigParser |
|----------|-------|----------|--------------|
| **Hierarchical** | Native | Manual | Limited |
| **Override** | CLI + File | CLI only | File only |
| **Composition** | Native | Manual | Manual |
| **Type Safety** | OmegaConf | None | None |
| **Tab Completion** | Yes | No | No |

**Decision:** Hydra + OmegaConf untuk hierarchical config, easy override, dan composition.

### 6.3 Why ONNX Runtime?

| Criteria | ONNX Runtime | TensorFlow.js | PyTorch Mobile |
|----------|-------------|-------------|----------------|
| **Web Support** | Excellent | Good | None |
| **WebGPU** | Stable | Experimental | N/A |
| **Performance** | Excellent | Good | N/A |
| **Model Format** | Standard | TF.js | TorchScript |
| **Frontend** | JS/TS | JS/TS | N/A |

**Decision:** ONNX Runtime Web karena WebGPU support yang stabil, performance terbaik, dan standard format.

### 6.4 Why NAFNet for Denoise?

| Criteria | NAFNet | Restormer | DnCNN |
|----------|--------|-----------|-------|
| **Params** | 1.8M | 16M | 0.5M |
| **Speed (CPU)** | Fast | Slow | Very Fast |
| **Quality** | Excellent | Excellent | Good |
| **Simplicity** | Very Simple | Complex | Simple |
| **ONNX Export** | Easy | Moderate | Easy |

**Decision:** NAFNet karena keseimbangan optimal antara quality, speed, dan simplicity. Variasi width/blocks untuk tiered devices.

### 6.5 Why PLKSR for SR?

| Criteria | PLKSR | Real-ESRGAN | SwinIR |
|----------|-------|-------------|--------|
| **Params** | 3-5M | 16M | 16M |
| **Speed (CPU)** | Fast | Slow | Slow |
| **Quality** | Excellent | Excellent | Excellent |
| **Mobile Optimized** | Yes (NTIRE winner) | No | No |
| **ONNX Export** | Easy | Moderate | Complex |

**Decision:** PLKSR karena NTIRE 2026 mobile winner, ringan, dan excellent quality.

### 6.6 Why U2Net for Segmentation?

| Criteria | U2Net | YOLO-Seg | MobileSAM |
|----------|-------|----------|-----------|
| **Params** | 1.1M | 2.9M | 10M |
| **Speed (CPU)** | Fast | Very Fast | Slow |
| **Quality** | Excellent | Good | Excellent |
| **Output** | Binary mask (per model) | Detection+Seg | Single object |
| **ONNX Export** | Easy | Easy | Moderate |

**Decision:** U2Net karena ringan dan excellent quality untuk masking. Kita men-*deploy* **tiga model biner U2Net terpisah**, masing-masing `num_classes=1` dengan **head sigmoid**, input **fixed 256×256** dan output **`[1, 1, 256, 256]`**:

- `segment-subject` — subject/foreground mask.
- `segment-background` — model tersendiri, dilatih pada mask subject yang di-invert (bukan diturunkan runtime dari subject).
- `segment-sky` — dilatih pada label sky ADE20K.

Ini **bukan** satu model 512×512 3-class softmax/argmax; tidak ada channel argmax. Setiap task adalah binary segmentation independen sehingga tiap mask bisa di-tune dan di-threshold sendiri.

---

## 7. Deployment Architecture

### 7.1 Development Environment

```
┌─────────────────────────────────────────┐
│         Developer Machine               │
│  ┌─────────┐  ┌─────────────────────┐ │
│  │  VSCode │  │  Docker Desktop       │ │
│  │  + PyCharm│  │  (GPU passthrough)  │ │
│  └─────────┘  └─────────────────────┘ │
│  ┌─────────┐  ┌─────────────────────┐ │
│  │  Python │  │  Local Dataset      │ │
│  │  3.10+  │  │  (SSD/NVMe)         │ │
│  └─────────┘  └─────────────────────┘ │
└─────────────────────────────────────────┘
```

### 7.2 Training Environment (Cloud)

```
┌─────────────────────────────────────────┐
│         Cloud Training (AWS/GCP)      │
│  ┌─────────────────────────────────┐   │
│  │  EC2 / GCE Instance             │   │
│  │  ┌─────────┐  ┌───────────────┐ │   │
│  │  │  GPU    │  │  Docker       │ │   │
│  │  │  (V100) │  │  Container    │ │   │
│  │  └─────────┘  └───────────────┘ │   │
│  │  ┌─────────┐  ┌───────────────┐ │   │
│  │  │  S3     │  │  WandB        │ │   │
│  │  │  Bucket │  │  Dashboard    │ │   │
│  │  └─────────┘  └───────────────┘ │   │
│  └─────────────────────────────────┘   │
└─────────────────────────────────────────┘
```

### 7.3 Production Model Serving

```
┌─────────────────────────────────────────┐
│         Model Registry (S3/GCS)        │
│  ┌─────────────────────────────────┐   │
│  │  public/models/                 │   │
│  │  (FIXED basenames — arch/tier    │   │
│  │   are internal ids, NEVER the    │   │
│  │   filename; the shipped artifact │   │
│  │   is the bare <name>.onnx, quant │   │
│  │   or not promoted to that name)  │   │
│  │  ├── denoise.onnx          (NAFNet) │
│  │  ├── superres-x2.onnx      (PLKSR)  │
│  │  ├── superres-x4.onnx      (PLKSR)  │
│  │  ├── segment-subject.onnx  (U2Net)  │
│  │  ├── segment-background.onnx (U2Net)│
│  │  └── segment-sky.onnx      (U2Net)  │
│  │  (optional *.metadata.json are     │
│  │   sidecars the frontend does NOT   │
│  │   load)                            │
│  └─────────────────────────────────┘   │
└─────────────────────────────────────────┘
```

### 7.4 Frontend Integration

```
┌─────────────────────────────────────────┐
│         Web Application (CDN)          │
│  ┌─────────────────────────────────┐   │
│  │  Frontend (React/Vue)           │   │
│  │  ┌─────────────────────────┐  │   │
│  │  │  ONNX Runtime Web       │  │   │
│  │  │  EP: [webgpu, wasm]     │  │   │
│  │  │  denoise.onnx           │  │   │
│  │  │  superres-x2/-x4.onnx   │  │   │
│  │  │  segment-subject/       │  │   │
│  │  │   -background/-sky.onnx │  │   │
│  │  └─────────────────────────┘  │   │
│  │  ┌─────────────────────────┐  │   │
│  │  │  Model Download         │  │   │
│  │  │  (Lazy load from CDN)   │  │   │
│  │  └─────────────────────────┘  │   │
│  └─────────────────────────────────┘   │
└─────────────────────────────────────────┘
```

---

## 8. Scalability Considerations

### 8.1 Vertical Scaling (Mixed Precision)

```python
# src/lumen_ai_engine/utils/amp.py
from torch.cuda.amp import autocast, GradScaler

class AMPTrainer:
    """Trainer dengan Automatic Mixed Precision."""

    def __init__(self, enabled: bool = True):
        self.enabled = enabled
        self.scaler = GradScaler() if enabled else None

    def train_step(self, model, batch, optimizer):
        with autocast(enabled=self.enabled):
            loss = model(batch)

        if self.scaler:
            self.scaler.scale(loss).backward()
            self.scaler.step(optimizer)
            self.scaler.update()
        else:
            loss.backward()
            optimizer.step()
```

---

## 9. Security Architecture

### 9.1 Data Security

```
┌─────────────────────────────────────────┐
│         Data Security Flow              │
│                                         │
│  Raw Dataset (Local)                    │
│       │                                 │
│       ▼                                 │
│  ┌─────────────┐                        │
│  │  Anonymize  │  <- Remove PII        │
│  └──────┬──────┘                        │
│         │                               │
│         ▼                               │
│  ┌─────────────┐                        │
│  │  Encrypt    │  <- AES-256            │
│  │  (at rest)  │                        │
│  └──────┬──────┘                        │
│         │                               │
│         ▼                               │
│  ┌─────────────┐                        │
│  │  Upload to  │  <- TLS 1.3           │
│  │  S3 (SSE)   │                        │
│  └─────────────┘                        │
└─────────────────────────────────────────┘
```

### 9.2 Model Security

```
┌─────────────────────────────────────────┐
│         Model Security Flow               │
│                                         │
│  Trained Model (.pth)                   │
│       │                                 │
│       ▼                                 │
│  ┌─────────────┐                        │
│  │  Sign Model │  <- GPG signature       │
│  └──────┬──────┘                        │
│         │                               │
│         ▼                               │
│  ┌─────────────┐                        │
│  │  Export to  │                        │
│  │  ONNX       │                        │
│  └──────┬──────┘                        │
│         │                               │
│         ▼                               │
│  ┌─────────────┐                        │
│  │  Upload to  │  <- Private bucket    │
│  │  Registry   │                        │
│  └─────────────┘                        │
└─────────────────────────────────────────┘
```

---

## 11. Disaster Recovery

### 11.1 Backup Strategy

| Asset | Frequency | Retention | Storage |
|-------|-----------|-----------|---------|
| Code | Every commit | Forever | Git |
| Configs | Every commit | Forever | Git |
| Checkpoints | Every epoch | Last 10 | S3 |
| Best models | On improvement | Forever | S3 + Registry |
| Logs | Real-time | 30 days | CloudWatch/WandB |
| Datasets | Weekly | Forever | S3 (versioned) |

### 11.2 Recovery Procedures

```bash
# Scenario 1: Training interrupted
# Recovery: Resume from last checkpoint
python -m lumen_ai_engine.scripts.train \
    --config configs/denoise/nafnet.yaml \
    --resume s3://checkpoints/nafnet/last.pth

# Scenario 2: Model corrupted
# Recovery: Re-export from best checkpoint
python -m lumen_ai_engine.scripts.export \
    --checkpoint s3://checkpoints/nafnet/best.pth \
    --output models/nafnet.onnx

# Scenario 3: Data loss
# Recovery: Restore from S3 versioned bucket
aws s3 cp s3://datasets/denoise/train/ s3://datasets/denoise/train/ \
    --recursive --version-id <version_id>
```

---

## 12. Future Architecture Evolution

### 12.1 Phase 2: Model Serving API

```
┌─────────────────────────────────────────┐
│         Model Serving (Phase 2)         │
│  ┌─────────────────────────────────┐   │
│  │  FastAPI / Triton Server        │   │
│  │  ┌─────────┐ ┌───────────────┐  │   │
│  │  │  REST   │ │  gRPC         │  │   │
│  │  │  API    │ │  API          │  │   │
│  │  └────┬────┘ └──────┬────────┘  │   │
│  │       │             │           │   │
│  │       └──────┬──────┘           │   │
│  │              │                   │   │
│  │       ┌──────┴──────┐            │   │
│  │       │  ONNX Runtime│            │   │
│  │       │  (Server)   │            │   │
│  │       └─────────────┘            │   │
│  └─────────────────────────────────┘   │
└─────────────────────────────────────────┘
```

### 12.2 Phase 3: AutoML Integration

```
┌─────────────────────────────────────────┐
│         AutoML (Phase 3)                │
│  ┌─────────────────────────────────┐   │
│  │  Optuna / Ray Tune              │   │
│  │  ┌─────────┐ ┌───────────────┐  │   │
│  │  │  Hyper  │ │  Neural       │  │   │
│  │  │  Search │ │  Architecture │  │   │
│  │  │         │ │  Search (NAS) │  │   │
│  │  └────┬────┘ └──────┬────────┘  │   │
│  │       │             │           │   │
│  │       └──────┬──────┘           │   │
│  │              │                   │   │
│  │       ┌──────┴──────┐            │   │
│  │       │  Best Model │            │   │
│  │       │  Selection  │            │   │
│  │       └─────────────┘            │   │
│  └─────────────────────────────────┘   │
└─────────────────────────────────────────┘
```

### 12.3 Phase 4: Federated Learning

```
┌─────────────────────────────────────────┐
│      Federated Learning (Phase 4)       │
│  ┌─────────┐ ┌─────────┐ ┌─────────┐  │
│  │ Client  │ │ Client  │ │ Client  │  │
│  │ (Mobile)│ │ (Mobile)│ │ (Mobile)│  │
│  └────┬────┘ └────┬────┘ └────┬────┘  │
│       │           │           │       │
│       └───────────┼───────────┘       │
│                   │                   │
│              ┌────┴────┐              │
│              │  Server │              │
│              │ (Aggre- │              │
│              │  gate)  │              │
│              └─────────┘              │
└─────────────────────────────────────────┘
```

---

## 13. Appendix

### A. Glossary

| Term | Definition |
|------|------------|
| **AMP** | Automatic Mixed Precision — training dengan FP16 untuk speedup |
| **ONNX** | Open Neural Network Exchange — interoperable model format |
| **ORT** | ONNX Runtime — inference engine untuk ONNX models |
| **PTQ** | Post-Training Quantization — quantize model setelah training |
| **QAT** | Quantization-Aware Training — quantize selama training |
| **mIoU** | mean Intersection over Union — segmentation metric |
| **LPIPS** | Learned Perceptual Image Patch Similarity — perceptual metric |
| **PSNR** | Peak Signal-to-Noise Ratio — image quality metric |
| **SSIM** | Structural Similarity Index — perceptual quality metric |

### B. Architecture Decision Records (ADRs)

| ADR | Title | Status |
|-----|-------|--------|
| ADR-001 | Use PyTorch over TensorFlow | Accepted |
| ADR-002 | Use Hydra for config management | Accepted |
| ADR-003 | Use ONNX Runtime Web for frontend | Accepted |
| ADR-004 | Use NAFNet for denoise | Accepted |
| ADR-005 | Use PLKSR for super-resolution | Accepted |
| ADR-006 | Use U2Net for segmentation | Accepted |
| ADR-007 | Use Factory Pattern for model registry | Accepted |
| ADR-008 | Use Template Method for trainers | Accepted |

### C. Reference Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                    REFERENCE: PYTORCH ECOSYSTEM                  │
│                                                                 │
│  ┌─────────┐  ┌─────────┐  ┌─────────┐  ┌─────────────────────┐│
│  │ PyTorch │  │  Hydra  │  │ WandB   │  │  ONNX Runtime       ││
│  │ (Core)  │  │ (Config)│  │(Tracking)│  │  (Inference)        ││
│  └─────────┘  └─────────┘  └─────────┘  └─────────────────────┘│
│                                                                 │
│  ┌─────────┐  ┌─────────┐  ┌─────────┐  ┌─────────────────────┐│
│  │Albument.│  │  timm   │  │ kornia  │  │  einops             ││
│  │(Augment)│  │ (Models)│  │(Vision) │  │  (Tensor ops)       ││
│  └─────────┘  └─────────┘  └─────────┘  └─────────────────────┘│
│                                                                 │
│  ┌─────────┐  ┌─────────┐  ┌─────────┐  ┌─────────────────────┐│
│  │ pytest  │  │  ruff   │  │  mypy   │  │  pre-commit         ││
│  │ (Test)  │  │ (Lint)  │  │(TypeChk)│  │  (Git hooks)        ││
│  └─────────┘  └─────────┘  └─────────┘  └─────────────────────┘│
└─────────────────────────────────────────────────────────────────┘
```
