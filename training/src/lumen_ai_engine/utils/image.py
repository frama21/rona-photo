"""Image IO and conversion helpers. All images are RGB float32 in [0, 1]."""

from __future__ import annotations

from pathlib import Path
from typing import Union

import numpy as np
import torch
from PIL import Image

PathLike = Union[str, Path]


def load_image(path: PathLike) -> np.ndarray:
    """Load an image as an HWC float32 RGB array in [0, 1]."""
    with Image.open(path) as img:
        img = img.convert("RGB")
        arr = np.asarray(img, dtype=np.float32) / 255.0
    return arr


def to_chw01(hwc: np.ndarray) -> torch.Tensor:
    """Convert an HWC [0, 1] numpy array to a CHW float32 torch tensor."""
    arr = np.ascontiguousarray(hwc, dtype=np.float32)
    tensor = torch.from_numpy(arr)
    if tensor.ndim == 2:  # grayscale HxW
        tensor = tensor.unsqueeze(-1)
    return tensor.permute(2, 0, 1).contiguous()


def tensor_to_uint8(tensor: torch.Tensor) -> np.ndarray:
    """Convert a CHW (or HWC) [0, 1] tensor to an HWC uint8 numpy array."""
    t = tensor.detach().cpu().float().clamp(0.0, 1.0)
    if t.ndim == 3 and t.shape[0] in (1, 3):  # CHW
        t = t.permute(1, 2, 0)
    arr = (t.numpy() * 255.0).round().astype(np.uint8)
    if arr.ndim == 3 and arr.shape[-1] == 1:
        arr = arr[..., 0]
    return arr


def save_image(tensor: torch.Tensor, path: PathLike) -> None:
    """Save a CHW/HWC [0, 1] tensor to disk as an image."""
    arr = tensor_to_uint8(tensor)
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    mode = "L" if arr.ndim == 2 else "RGB"
    Image.fromarray(arr, mode=mode).save(path)
