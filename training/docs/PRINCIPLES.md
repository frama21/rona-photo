# PRINCIPLES.md

## LUMEN Model-Training — Engineering Principles

**Version:** 1.0.0  
**Date:** 2026-07-20  
**Status:** Mandatory for all contributors

---

## 1. Philosophy

> "Code is read 10x more than it is written. Write for the reader, not the compiler."

Framework ini dirancang untuk **dihandover**, **dimaintain**, dan **diextend** oleh tim yang mungkin berbeda dari penulis asli. Setiap baris kode harus menjawab pertanyaan "Apa yang dilakukan ini?" dan "Mengapa dilakukan ini?" tanpa memerlukan penjelasan verbal.

---

## 2. Core Principles

### 2.1 CLEAN CODE

**Definition:** Kode yang bersih, terstruktur, dan mudah dipahami.

**Rules:**
- **Meaningful Names:** Variable, function, dan class names harus menggambarkan intent.
  ```python
  # Bad
  def proc(d, n):
      return d * n

  # Good
  def calculate_psnr(image: torch.Tensor, noise_level: float) -> float:
      """Calculate Peak Signal-to-Noise Ratio."""
      return image * noise_level
  ```

- **Single Responsibility:** Satu function = satu tugas.
  ```python
  # Bad — melakukan 3 hal
  def train_and_evaluate_and_save(model, data, epochs):
      ...

  # Good — dipisah
  def train_epoch(model, dataloader, optimizer) -> dict:
      ...

  def evaluate_model(model, dataloader) -> dict:
      ...

  def save_checkpoint(model, path: Path) -> None:
      ...
  ```

- **Keep Functions Short:** Maksimal 20-30 lines per function. Jika lebih, pecah.

- **Avoid Comments That Explain the Obvious:**
  ```python
  # Bad
  i = i + 1  # Increment i by 1

  # Good — explain WHY, not WHAT
  i = i + 1  # Skip padding token in loss calculation
  ```

- **Error Handling as First-Class Citizen:**
  ```python
  # Bad
  def load_config(path):
      with open(path) as f:
          return yaml.safe_load(f)  # Bisa crash tanpa context

  # Good
  def load_config(path: Path) -> dict:
      """Load YAML config with validation."""
      if not path.exists():
          raise FileNotFoundError(f"Config not found: {path}")
      if not path.suffix in ('.yaml', '.yml'):
          raise ValueError(f"Expected .yaml or .yml, got {path.suffix}")
      with open(path, 'r') as f:
          config = yaml.safe_load(f)
      return validate_config(config)
  ```

### 2.2 YAGNI (You Ain't Gonna Need It)

**Definition:** Jangan implementasi fitur yang belum dibutuhkan. Hindari over-engineering.

**Rules:**
- Jangan buat abstract class untuk sesuatu yang hanya punya 1 implementasi.
- Jangan buat plugin system jika belum ada requirement untuk plugin.
- Jangan optimize prematurely — measure first, optimize second.

**Examples:**
```python
# Bad — over-engineered untuk 1 model type
class BaseModel(ABC):
    @abstractmethod
    def forward(self, x): ...

class DenoiseModel(BaseModel): ...
class SRModel(BaseModel): ...
class SegModel(BaseModel): ...

# Saat ini hanya butuh Denoise — jangan buat abstraction dulu
# Good — simple, direct
class NAFNet(nn.Module):
    def __init__(self, ...):
        ...
    def forward(self, x: torch.Tensor) -> torch.Tensor:
        ...

# Extract commonality SAAT sudah ada 3+ implementasi yang mirip
```

### 2.3 DRY (Don't Repeat Yourself)

**Definition:** Setiap piece of knowledge harus punya single, unambiguous representation.

**Rules:**
- Extract common logic ke utility functions.
- Gunakan inheritance/composition untuk shared behavior.
- Config values harus di-single-source (tidak hardcode di multiple files).

**Examples:**
```python
# Bad — repeated preprocessing logic
class DenoiseDataset(Dataset):
    def __getitem__(self, idx):
        img = Image.open(self.paths[idx])
        img = np.array(img, np.float32) / 255.0   # to [0, 1]
        img = np.transpose(img, (2, 0, 1))         # HWC -> CHW
        return img

class SRDataset(Dataset):
    def __getitem__(self, idx):
        img = Image.open(self.paths[idx])
        img = np.array(img, np.float32) / 255.0   # SAME logic repeated
        img = np.transpose(img, (2, 0, 1))
        return img

# Good — extracted to utility (matches the [0,1] contract: raw /255, no mean/std)
from .utils.image import to_chw01

class DenoiseDataset(Dataset):
    def __getitem__(self, idx):
        return to_chw01(load_image(self.paths[idx]))

class SRDataset(Dataset):
    def __getitem__(self, idx):
        return to_chw01(load_image(self.paths[idx]))
```

### 2.4 KISS (Keep It Simple, Stupid)

**Definition:** Solusi paling sederhana yang bekerja adalah solusi terbaik.

**Rules:**
- Hindari premature abstraction.
- Prefer composition over inheritance.
- Gunakan built-in Python/PyTorch features sebelum membuat custom solution.

**Examples:**
```python
# Bad — custom training loop yang kompleks
class CustomTrainer:
    def __init__(self, ...):
        self.step_counter = 0
        self.epoch_counter = 0
        self.gradient_accumulation_steps = 4
        self._internal_state = {}
        ...

# Good — PyTorch Lightning atau simple loop
from pytorch_lightning import LightningModule, Trainer

# ATAU simple manual loop (untuk kontrol penuh)
for epoch in range(num_epochs):
    for batch in dataloader:
        loss = model(batch)
        loss.backward()
        optimizer.step()
        optimizer.zero_grad()
```

### 2.5 SEMANTIC

**Definition:** Kode harus mengkomunikasikan intent dan domain knowledge.

**Rules:**
- Gunakan domain language (ubiquitous language) dari problem domain.
- Type hints wajib untuk semua public APIs.
- Docstring wajib untuk semua modules, classes, dan public functions.

**Examples:**
```python
from typing import Tuple
import torch
from torch import nn

class NAFBlock(nn.Module):
    """Nonlinear Activation Free Block for image restoration.

    This block uses a simple gating mechanism instead of traditional
    nonlinear activations (ReLU, GELU), making it highly efficient
    for CPU inference while maintaining restoration quality.

    Reference:
        Chen et al. "Simple Baselines for Image Restoration", ECCV 2022.

    Args:
        channels: Number of input/output channels.
        dw_expand: Expansion ratio for depthwise convolution.
        ffn_expand: Expansion ratio for feed-forward network.

    Example:
        >>> block = NAFBlock(channels=64)
        >>> x = torch.randn(1, 64, 256, 256)
        >>> out = block(x)
        >>> assert out.shape == x.shape
    """

    def __init__(self, channels: int, dw_expand: int = 2, ffn_expand: int = 2):
        super().__init__()
        ...

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        """Forward pass with residual connection."""
        ...
```

### 2.6 MAINTAINABLE

**Definition:** Kode harus mudah dimodifikasi, di-debug, dan di-refactor.

**Rules:**
- Dependency injection untuk testability.
- Logging yang informatif (bukan print statements).
- Configuration externalized (tidak hardcode).

**Examples:**
```python
# Bad — hardcoded, tidak testable
class Trainer:
    def __init__(self):
        self.model = NAFNet(width=64, num_blks=8)
        self.optimizer = Adam(self.model.parameters(), lr=1e-4)
        self.device = torch.device('cuda')

# Good — injectable, testable
class Trainer:
    def __init__(
        self,
        model: nn.Module,
        optimizer: torch.optim.Optimizer,
        device: torch.device,
        config: TrainingConfig,
    ):
        self.model = model.to(device)
        self.optimizer = optimizer
        self.device = device
        self.config = config
        self.logger = logging.getLogger(__name__)
```

### 2.7 REUSABLE

**Definition:** Komponen harus reusable di berbagai context tanpa modifikasi.

**Rules:**
- Pure functions untuk utility logic.
- Generic types untuk dataset dan dataloader.
- Plugin architecture untuk model architectures (setelah ada 3+ implementasi).

**Examples:**
```python
# Good — generic dataset
from typing import Callable, Optional
from pathlib import Path

class ImageDataset(Dataset):
    """Generic image dataset with transform pipeline."""

    def __init__(
        self,
        image_dir: Path,
        transform: Optional[Callable] = None,
        target_transform: Optional[Callable] = None,
    ):
        self.image_dir = image_dir
        self.transform = transform
        self.target_transform = target_transform
        self.image_paths = sorted(image_dir.glob('*.png'))

    def __getitem__(self, idx: int) -> Tuple[torch.Tensor, torch.Tensor]:
        image = load_image(self.image_paths[idx])
        target = image.clone()  # For self-supervised tasks

        if self.transform:
            image = self.transform(image)
        if self.target_transform:
            target = self.target_transform(target)

        return image, target
```

### 2.8 EASY TO HANDOVER

**Definition:** Developer baru harus bisa productive dalam 1 hari.

**Rules:**
- README dengan quickstart guide.
- Makefile / task runner untuk common commands.
- Consistent project structure (follows PyTorch ecosystem conventions).
- ADRs (Architecture Decision Records) untuk keputusan penting.

**Project Structure Convention:**
```
lumen_ai_engine/
├── README.md              # Quickstart, installation
├── Makefile               # Common commands
├── pyproject.toml         # Dependencies, build config
├── configs/               # YAML configs per experiment
│   ├── denoise/
│   ├── sr/
│   └── segmentation/
├── src/
│   └── lumen_ai_engine/      # Main package
│       ├── __init__.py
│       ├── models/        # Model architectures
│       ├── datasets/      # Dataset classes
│       ├── trainers/      # Training loops
│       ├── exporters/     # ONNX export
│       ├── utils/         # Utilities
│       ├── configs/       # Config management
│       └── scripts/       # CLI entry points (python -m lumen_ai_engine.scripts.train)
│           ├── train.py
│           ├── evaluate.py
│           └── export.py
├── tests/                 # Test suite
├── docs/                  # Documentation
├── experiments/           # Training outputs (gitignored)
└── docker/                # Docker configs
```

### 2.9 EASY TO UNDERSTAND

**Definition:** Kode harus self-documenting. Reader tidak perlu membaca 10 file untuk memahami 1 function.

**Rules:**
- Locality of behavior: logic yang berkaitan berada di tempat yang sama.
- Avoid magic numbers — gunakan named constants.
- Avoid deep nesting — early return pattern.

**Examples:**
```python
# Bad — deep nesting, magic numbers
 def process_image(img):
     if img is not None:
         if img.shape[0] > 256:
             if img.shape[1] > 256:
                 img = img[:256, :256]
                 img = img * 255
                 return img
     return None

# Good — flat, explicit
MIN_IMAGE_SIZE = 256
MAX_CROP_SIZE = 256
UINT8_MAX = 255

def process_image(img: Optional[np.ndarray]) -> Optional[np.ndarray]:
    """Crop and normalize image for model input."""
    if img is None:
        return None

    if img.shape[0] < MIN_IMAGE_SIZE or img.shape[1] < MIN_IMAGE_SIZE:
        return None

    img = img[:MAX_CROP_SIZE, :MAX_CROP_SIZE]
    img = img * UINT8_MAX
    return img
```

---

## 3. Code Review Checklist

Sebelum merge, PR harus memenuhi:

- [ ] Semua public functions memiliki type hints
- [ ] Semua public functions memiliki docstring (Google style)
- [ ] Tidak ada magic numbers (gunakan constants)
- [ ] Tidak ada code duplication (DRY)
- [ ] Error handling proper (tidak bare except)
- [ ] Logging digunakan, bukan print
- [ ] Tests coverage > 80% untuk new code
- [ ] Config externalized, tidak hardcode
- [ ] ADR ditulis untuk architectural decisions
- [ ] README diupdate jika ada breaking changes

---

## 4. Naming Conventions

### 4.1 Python
| Entity | Convention | Example |
|--------|-----------|---------|
| Package | snake_case (underscores allowed) | `lumen_ai_engine` |
| Module | lowercase, underscore | `nafnet_model.py` |
| Class | PascalCase | `NAFNet`, `TrainingConfig` |
| Function | snake_case | `train_epoch`, `export_onnx` |
| Constant | UPPER_SNAKE_CASE | `MAX_EPOCHS`, `DEFAULT_LR` |
| Variable | snake_case | `batch_size`, `learning_rate` |
| Private | leading underscore | `_internal_state`, `_validate()` |

### 4.2 Config Files (YAML)
```yaml
# Good — hierarchical, explicit
model:
  name: "nafnet"
  width: 64
  num_blocks: 8

training:
  batch_size: 16
  learning_rate: 0.0001
  num_epochs: 300

data:
  train_dir: "data/denoise/train"
  val_dir: "data/denoise/val"
  image_size: 512
```

---

## 5. Anti-Patterns (Dilarang)

| Anti-Pattern | Contoh | Solusi |
|-------------|--------|--------|
| God Object | Class dengan 50+ methods | Split ke multiple classes |
| Spaghetti Code | Control flow yang tidak terstruktur | Extract functions, use state machines |
| Copy-Paste Programming | Logic yang sama di 3+ tempat | Extract ke utility function |
| Premature Optimization | Optimizing tanpa profiling | Profile dulu, optimize bottleneck |
| Hardcoded Config | `lr = 0.001` di 10 file | Single config file |
| Silent Failures | `try: ... except: pass` | Log error, re-raise, atau return Result type |
| Magic Strings | `if model_type == "nafnet":` | Gunakan Enum: `ModelType.NAFNET` |

---

## 6. References

- Clean Code — Robert C. Martin
- The Pragmatic Programmer — Andrew Hunt, David Thomas
- Google Python Style Guide
- PyTorch Coding Conventions
- ONNX Runtime Best Practices
