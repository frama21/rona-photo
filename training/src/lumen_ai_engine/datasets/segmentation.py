"""Binary segmentation dataset (fixed 256x256) with procedural blob fallback."""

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
    load_mask_gray,
    procedural_image,
    procedural_mask,
    resize_gray,
    resize_hwc,
)
from lumen_ai_engine.datasets.factory import DatasetFactory


@DatasetFactory.register("segmentation")
class SegmentationDataset(Dataset):
    """Image/mask dataset for binary segmentation at a fixed 256x256 size.

    Directory layout::

        root/
        ├── images/   # RGB images
        └── masks/    # single-channel binary masks (matched by filename stem)

    ``invert`` flips the target mask (used for the ``background`` slot, whose
    targets are inverted ``subject`` masks). Falls back to procedural
    image/blob-mask pairs when ``root`` is missing/empty.

    Returns ``(img_chw01, mask_1x256)`` — image is CHW float32 [0,1] and mask
    is [1, 256, 256] float32 in {0, 1}.
    """

    def __init__(
        self,
        root: str = "",
        split: str = "train",
        image_size: int = 256,
        invert: bool = False,
        transform: Optional[Callable] = None,
        length: int = 256,
    ) -> None:
        self.root = Path(root) if root else None
        self.split = split
        self.image_size = image_size
        self.invert = invert
        self.transform = transform
        self._length = length

        self.image_files = []
        self.mask_files = []
        self.procedural = True
        if self.root is not None:
            self.image_files = list_images(self.root / "images")
            if self.image_files:
                self.procedural = False
                masks = {p.stem: p for p in list_images(self.root / "masks")}
                self.mask_files = [masks.get(p.stem) for p in self.image_files]

    def __len__(self) -> int:
        return self._length if self.procedural else len(self.image_files)

    def __getitem__(self, idx: int) -> Tuple[torch.Tensor, torch.Tensor]:
        size = self.image_size

        if self.procedural:
            img = procedural_image(size, seed=idx)
            mask = procedural_mask(size, seed=idx)
        else:
            img = resize_hwc(load_image_rgb(self.image_files[idx]), size)
            mask_path = self.mask_files[idx]
            if mask_path is not None:
                mask = resize_gray(load_mask_gray(mask_path), size)
                mask = (mask > 0.5).astype(np.float32)
            else:
                mask = np.zeros((size, size), dtype=np.float32)

        if self.invert:
            mask = 1.0 - mask

        if self.transform is not None:
            out = self.transform(image=img, mask=mask)
            img, mask = out.get("image", img), out.get("mask", mask)

        img_t = hwc_to_chw01(img)
        mask_t = torch.from_numpy(np.ascontiguousarray(mask)).float().unsqueeze(0)
        return img_t, mask_t
