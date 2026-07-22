"""SIDD real-noise RAW (Bayer) denoising dataset.

Real noisy/clean pairs from SIDD (Smartphone Image Denoising Dataset), RAW-RGB
domain. The 2x2 Bayer mosaic is *packed* into 4 channels at half resolution
(the SID / Learning-to-See-in-the-Dark convention), so the model is a 4->4
channel NAFNet operating on packed RAW in [0, 1].

Expected on-disk layout (produced by ``scripts/prep_sidd_raw.py``)::

    <root>/
    ├── noisy/   # <id>.npy, each (4, H, W) float16/32, packed Bayer, [0,1]
    └── clean/   # <id>.npy, matching ids

Returns ``(noisy_4chw, clean_4chw)`` — CHW float32 tensors in [0, 1].

Note: geometric augmentation (flip/rotate) is intentionally NOT applied here —
flipping/rotating the *packed* representation scrambles the 2x2 sub-pixel
positions. Diversity comes from random crops over the large SIDD images.
"""

from __future__ import annotations

from pathlib import Path
from typing import List, Optional, Tuple

import numpy as np
import torch
from torch.utils.data import Dataset

from lumen_ai_engine.datasets.factory import DatasetFactory


def pack_bayer(bayer: np.ndarray) -> np.ndarray:
    """Pack an (H, W) Bayer mosaic into (4, H//2, W//2) as [tl, tr, bl, br]."""
    if bayer.ndim == 3 and bayer.shape[-1] == 1:
        bayer = bayer[..., 0]
    h, w = bayer.shape[:2]
    h -= h % 2
    w -= w % 2
    bayer = bayer[:h, :w]
    return np.stack(
        [bayer[0::2, 0::2], bayer[0::2, 1::2], bayer[1::2, 0::2], bayer[1::2, 1::2]],
        axis=0,
    ).astype(np.float32)


def unpack_bayer(packed: np.ndarray) -> np.ndarray:
    """Inverse of :func:`pack_bayer`: (4, h, w) -> (2h, 2w) Bayer mosaic."""
    c, h, w = packed.shape
    out = np.zeros((h * 2, w * 2), dtype=packed.dtype)
    out[0::2, 0::2], out[0::2, 1::2] = packed[0], packed[1]
    out[1::2, 0::2], out[1::2, 1::2] = packed[2], packed[3]
    return out


@DatasetFactory.register("sidd_raw")
class SIDDRawDataset(Dataset):
    """Paired real-noise packed-RAW dataset for denoising."""

    def __init__(
        self,
        root: str = "",
        split: str = "train",
        image_size: int = 128,
        length: int = 256,
        samples_per_epoch: Optional[int] = None,
        **_: object,
    ) -> None:
        # image_size is in *packed* pixels (128 packed == 256 Bayer).
        self.root = Path(root) if root else None
        self.split = split
        self.image_size = int(image_size)
        self._length = length
        # Train sees many fresh random crops per image per epoch (SIDD has only
        # 320 huge images; one crop each would badly undertrain the denoiser).
        self.samples_per_epoch = int(samples_per_epoch) if samples_per_epoch else None
        self.pairs: List[Tuple[Path, Path]] = []
        if self.root is not None:
            noisy_dir, clean_dir = self.root / "noisy", self.root / "clean"
            if noisy_dir.is_dir() and clean_dir.is_dir():
                for n in sorted(noisy_dir.glob("*.npy")):
                    c = clean_dir / n.name
                    if c.exists():
                        self.pairs.append((n, c))

    def __len__(self) -> int:
        if not self.pairs:
            return self._length
        if self.split == "train" and self.samples_per_epoch:
            return self.samples_per_epoch
        return len(self.pairs)

    def _rand_crop(self, noisy: np.ndarray, clean: np.ndarray, rng) -> Tuple[np.ndarray, np.ndarray]:
        _, h, w = noisy.shape
        s = self.image_size
        if h < s or w < s:  # pad-by-tile guard: fall back to whole image
            return noisy, clean
        y = int(rng.integers(0, h - s + 1))
        x = int(rng.integers(0, w - s + 1))
        return noisy[:, y : y + s, x : x + s], clean[:, y : y + s, x : x + s]

    def _center_crop(self, arr: np.ndarray) -> np.ndarray:
        _, h, w = arr.shape
        s = self.image_size
        if h <= s and w <= s:
            return arr
        y, x = (h - s) // 2, (w - s) // 2
        return arr[:, y : y + s, x : x + s]

    def __getitem__(self, idx: int) -> Tuple[torch.Tensor, torch.Tensor]:
        if not self.pairs:  # offline fallback: synthetic packed-raw noise
            rng = np.random.default_rng(idx)
            clean = rng.uniform(0, 1, (4, self.image_size, self.image_size)).astype(np.float32)
            noisy = np.clip(clean + rng.normal(0, 0.05, clean.shape), 0, 1).astype(np.float32)
            return torch.from_numpy(noisy), torch.from_numpy(clean)

        npath, cpath = self.pairs[idx % len(self.pairs)]
        noisy = np.load(npath).astype(np.float32)
        clean = np.load(cpath).astype(np.float32)
        if self.split == "train":
            # fresh (unseeded) rng -> a new random crop every call/epoch
            noisy, clean = self._rand_crop(noisy, clean, np.random.default_rng())
        else:
            noisy, clean = self._center_crop(noisy), self._center_crop(clean)
        return torch.from_numpy(np.ascontiguousarray(noisy)), torch.from_numpy(np.ascontiguousarray(clean))
