"""Super-resolution dataset with on-the-fly bicubic LR and procedural fallback."""

from __future__ import annotations

from pathlib import Path
from typing import Callable, Optional, Tuple

import numpy as np
import torch
from torch.utils.data import Dataset

from lumen_ai_engine.datasets._common import (
    hwc_to_chw01,
    list_images,
    load_image_rgb,
    procedural_image,
    random_crop_hwc,
    resize_hwc,
)
from lumen_ai_engine.datasets.factory import DatasetFactory


def _bicubic_downscale(hwc: np.ndarray, scale: int) -> np.ndarray:
    """Bicubic downscale an HWC [0,1] image by an integer ``scale``."""
    from PIL import Image

    h, w = hwc.shape[:2]
    arr = np.clip(hwc * 255.0, 0, 255).astype(np.uint8)
    im = Image.fromarray(arr, mode="RGB").resize(
        (max(1, w // scale), max(1, h // scale)), Image.BICUBIC
    )
    return np.asarray(im, dtype=np.float32) / 255.0


@DatasetFactory.register("super_resolution")
class SuperResolutionDataset(Dataset):
    """Paired (LR, HR) dataset for super-resolution.

    Directory layout::

        root/
        ├── HR/       # high-resolution images (required if data present)
        └── LR/       # optional pre-generated low-resolution images

    LR is produced by bicubic downscale when ``pre_downsample`` is False or no
    ``LR/`` directory exists. Falls back to procedural images when ``root`` is
    missing/empty.

    Returns ``(lr_chw01, hr_chw01)`` — CHW float32 tensors in [0, 1]; the HR
    patch is ``image_size`` and the LR patch is ``image_size // scale``.
    """

    def __init__(
        self,
        root: str = "",
        scale: int = 2,
        split: str = "train",
        image_size: int = 128,
        pre_downsample: bool = False,
        degradation: str = "bicubic",
        transform: Optional[Callable] = None,
        length: int = 256,
    ) -> None:
        if scale not in (2, 4):
            raise ValueError(f"scale must be 2 or 4, got {scale}")
        if image_size % scale != 0:
            raise ValueError(f"image_size {image_size} must be divisible by scale {scale}")
        self.root = Path(root) if root else None
        self.scale = scale
        self.split = split
        self.image_size = image_size
        self.pre_downsample = pre_downsample
        self.degradation = degradation
        self.transform = transform
        self._length = length

        self.hr_files = []
        self.lr_files = []
        self.procedural = True
        if self.root is not None:
            self.hr_files = list_images(self.root / "HR")
            if self.hr_files:
                self.procedural = False
                if pre_downsample:
                    lr = {p.name: p for p in list_images(self.root / "LR")}
                    self.lr_files = [lr.get(p.name) for p in self.hr_files]

    def __len__(self) -> int:
        return self._length if self.procedural else len(self.hr_files)

    def __getitem__(self, idx: int) -> Tuple[torch.Tensor, torch.Tensor]:
        rng = np.random.default_rng(idx if self.split == "train" else idx + 10_000)
        lr_size = self.image_size // self.scale

        if self.procedural:
            hr = procedural_image(self.image_size, seed=idx)
        else:
            hr = load_image_rgb(self.hr_files[idx])
            if self.split == "train":
                hr = random_crop_hwc(hr, self.image_size, rng)
            else:
                hr = resize_hwc(hr, self.image_size)

        lr_path = self.lr_files[idx] if idx < len(self.lr_files) else None
        if lr_path is not None:
            lr = load_image_rgb(lr_path)
            if lr.shape[:2] != (lr_size, lr_size):
                lr = resize_hwc(lr, lr_size)
        else:
            lr = _bicubic_downscale(hr, self.scale)
            if lr.shape[:2] != (lr_size, lr_size):
                lr = resize_hwc(lr, lr_size)

        if self.transform is not None:
            out = self.transform(image=lr, hr=hr)
            lr, hr = out.get("image", lr), out.get("hr", hr)

        return hwc_to_chw01(lr), hwc_to_chw01(hr)
