"""Shared helpers for the dataset subtree.

Provides image IO (PIL-based, self-contained) and deterministic procedural
image/mask generators used as an offline fallback so smoke runs work without
any real data on disk.
"""

from __future__ import annotations

from pathlib import Path
from typing import List

import numpy as np
import torch

IMG_EXTS = (".png", ".jpg", ".jpeg", ".bmp", ".tif", ".tiff")


def list_images(directory: Path) -> List[Path]:
    """Return a sorted list of image files under ``directory`` (non-recursive+recursive)."""
    if not directory.is_dir():
        return []
    files = [
        p
        for p in sorted(directory.rglob("*"))
        if p.is_file() and p.suffix.lower() in IMG_EXTS
    ]
    return files


def load_image_rgb(path: Path) -> np.ndarray:
    """Load an image as HWC float32 RGB in [0, 1]."""
    from PIL import Image

    with Image.open(path) as im:
        arr = np.asarray(im.convert("RGB"), dtype=np.float32) / 255.0
    return arr


def load_mask_gray(path: Path) -> np.ndarray:
    """Load a single-channel mask as HW float32 in [0, 1]."""
    from PIL import Image

    with Image.open(path) as im:
        arr = np.asarray(im.convert("L"), dtype=np.float32) / 255.0
    return arr


def hwc_to_chw01(hwc: np.ndarray) -> torch.Tensor:
    """Convert an HWC float array in [0, 1] to a CHW float32 tensor."""
    chw = np.ascontiguousarray(np.transpose(hwc, (2, 0, 1)))
    return torch.from_numpy(chw).float().clamp_(0.0, 1.0)


def resize_hwc(hwc: np.ndarray, size: int) -> np.ndarray:
    """Bilinearly resize an HWC image to ``size`` x ``size`` in [0, 1]."""
    from PIL import Image

    arr = np.clip(hwc * 255.0, 0, 255).astype(np.uint8)
    im = Image.fromarray(arr, mode="RGB").resize((size, size), Image.BILINEAR)
    return np.asarray(im, dtype=np.float32) / 255.0


def resize_gray(hw: np.ndarray, size: int) -> np.ndarray:
    """Nearest-resize a single-channel mask to ``size`` x ``size``."""
    from PIL import Image

    arr = np.clip(hw * 255.0, 0, 255).astype(np.uint8)
    im = Image.fromarray(arr, mode="L").resize((size, size), Image.NEAREST)
    return np.asarray(im, dtype=np.float32) / 255.0


def random_crop_hwc(hwc: np.ndarray, size: int, rng: np.random.Generator) -> np.ndarray:
    """Random square crop of ``size``; upsizes first if the image is too small."""
    h, w = hwc.shape[:2]
    if h < size or w < size:
        hwc = resize_hwc(hwc, size)
        return hwc
    top = int(rng.integers(0, h - size + 1))
    left = int(rng.integers(0, w - size + 1))
    return hwc[top : top + size, left : left + size, :]


def procedural_image(size: int, seed: int) -> np.ndarray:
    """Deterministic smooth-ish synthetic RGB image, HWC float32 in [0, 1]."""
    rng = np.random.default_rng(seed)
    yy, xx = np.meshgrid(
        np.linspace(0.0, 1.0, size, dtype=np.float32),
        np.linspace(0.0, 1.0, size, dtype=np.float32),
        indexing="ij",
    )
    img = np.zeros((size, size, 3), dtype=np.float32)
    for c in range(3):
        fx = float(rng.uniform(1.0, 4.0))
        fy = float(rng.uniform(1.0, 4.0))
        phase = float(rng.uniform(0.0, np.pi))
        amp = float(rng.uniform(0.2, 0.5))
        bias = float(rng.uniform(0.3, 0.6))
        img[..., c] = bias + amp * np.sin(2 * np.pi * (fx * xx + fy * yy) + phase)
    # A few soft blobs for structure.
    for _ in range(int(rng.integers(2, 5))):
        cy, cx = rng.uniform(0.0, 1.0, size=2)
        rad = float(rng.uniform(0.1, 0.3))
        col = rng.uniform(0.0, 1.0, size=3).astype(np.float32)
        dist = (xx - cx) ** 2 + (yy - cy) ** 2
        mask = np.exp(-dist / (2 * rad**2)).astype(np.float32)
        img += mask[..., None] * col[None, None, :] * 0.4
    return np.clip(img, 0.0, 1.0)


def procedural_mask(size: int, seed: int) -> np.ndarray:
    """Deterministic binary blob mask, HW float32 in {0, 1}."""
    rng = np.random.default_rng(seed)
    yy, xx = np.meshgrid(
        np.linspace(0.0, 1.0, size, dtype=np.float32),
        np.linspace(0.0, 1.0, size, dtype=np.float32),
        indexing="ij",
    )
    acc = np.zeros((size, size), dtype=np.float32)
    for _ in range(int(rng.integers(1, 4))):
        cy, cx = rng.uniform(0.25, 0.75, size=2)
        rad = float(rng.uniform(0.15, 0.35))
        dist = (xx - cx) ** 2 + (yy - cy) ** 2
        acc += np.exp(-dist / (2 * rad**2)).astype(np.float32)
    return (acc > 0.5).astype(np.float32)


def add_noise(clean: np.ndarray, noise_type: str, sigma: float,
              rng: np.random.Generator) -> np.ndarray:
    """Return a noisy copy of ``clean`` (HWC [0,1]) for the given noise model."""
    if noise_type == "gaussian":
        noisy = clean + rng.normal(0.0, sigma, size=clean.shape).astype(np.float32)
    elif noise_type == "poisson":
        # Higher sigma -> fewer photons -> more shot noise.
        scale = max(1.0, (1.0 - sigma) * 255.0)
        noisy = rng.poisson(np.clip(clean, 0, 1) * scale).astype(np.float32) / scale
    elif noise_type == "mixed":
        noisy = clean + rng.normal(0.0, sigma, size=clean.shape).astype(np.float32)
        scale = max(1.0, (1.0 - sigma) * 255.0)
        noisy = rng.poisson(np.clip(noisy, 0, 1) * scale).astype(np.float32) / scale
    else:
        raise ValueError(f"Unknown noise_type: {noise_type!r}")
    return np.clip(noisy, 0.0, 1.0)
