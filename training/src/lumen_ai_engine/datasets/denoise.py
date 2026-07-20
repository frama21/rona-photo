"""Denoising dataset with synthetic noise and offline procedural fallback."""

from __future__ import annotations

from pathlib import Path
from typing import Callable, Optional, Tuple

import numpy as np
import torch
from torch.utils.data import Dataset

from lumen_ai_engine.datasets._common import (
    add_noise,
    hwc_to_chw01,
    list_images,
    load_image_rgb,
    procedural_image,
    random_crop_hwc,
    resize_hwc,
)
from lumen_ai_engine.datasets.factory import DatasetFactory


@DatasetFactory.register("denoise")
class DenoiseDataset(Dataset):
    """Paired (noisy, clean) dataset for image denoising.

    Directory layout::

        root/
        ├── clean/    # clean ground-truth images (required if data present)
        └── noisy/    # optional pre-generated noisy images

    If ``noisy/`` is absent, noise is synthesised on the fly from ``clean/``.
    If ``root`` is missing/empty, procedural images are generated so the
    pipeline runs fully offline.

    Returns ``(noisy_chw01, clean_chw01)`` — both CHW float32 tensors in [0, 1].
    """

    def __init__(
        self,
        root: str = "",
        split: str = "train",
        noise_type: str = "gaussian",
        noise_level: Tuple[float, float] = (0.0, 0.2),
        image_size: int = 128,
        transform: Optional[Callable] = None,
        length: int = 256,
    ) -> None:
        self.root = Path(root) if root else None
        self.split = split
        self.noise_type = noise_type
        self.noise_level = noise_level
        self.image_size = image_size
        self.transform = transform
        self._length = length

        self.clean_files = []
        self.noisy_files = []
        self.procedural = True
        if self.root is not None:
            clean_dir = self.root / "clean"
            self.clean_files = list_images(clean_dir)
            if self.clean_files:
                self.procedural = False
                noisy_dir = self.root / "noisy"
                noisy = {p.name: p for p in list_images(noisy_dir)}
                self.noisy_files = [noisy.get(p.name) for p in self.clean_files]

    def __len__(self) -> int:
        return self._length if self.procedural else len(self.clean_files)

    def _sample_sigma(self, rng: np.random.Generator) -> float:
        lo, hi = self.noise_level
        if hi <= lo:
            return float(lo)
        return float(rng.uniform(lo, hi))

    def __getitem__(self, idx: int) -> Tuple[torch.Tensor, torch.Tensor]:
        rng = np.random.default_rng(idx if self.split == "train" else idx + 10_000)

        if self.procedural:
            clean = procedural_image(self.image_size, seed=idx)
        else:
            clean = load_image_rgb(self.clean_files[idx])
            if self.split == "train":
                clean = random_crop_hwc(clean, self.image_size, rng)
            else:
                clean = resize_hwc(clean, self.image_size)

        noisy_path = self.noisy_files[idx] if idx < len(self.noisy_files) else None
        if noisy_path is not None:
            noisy = load_image_rgb(noisy_path)
            if noisy.shape != clean.shape:
                noisy = resize_hwc(noisy, self.image_size)
        else:
            sigma = self._sample_sigma(rng)
            noisy = add_noise(clean, self.noise_type, sigma, rng)

        if self.transform is not None:
            out = self.transform(image=noisy, clean=clean)
            noisy, clean = out.get("image", noisy), out.get("clean", clean)

        return hwc_to_chw01(noisy), hwc_to_chw01(clean)
