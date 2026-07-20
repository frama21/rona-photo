#!/usr/bin/env python3
"""Background-segmentation data by inverting subject (saliency) masks, per split.

background mask = 255 - subject mask; images are reused (symlinked). Processes
both train/ and val/ so the split matches the subject dataset. Reads/writes the
SegmentationDataset layout <root>/{train,val}/{images,masks}.

    python make_background_masks.py data/segmentation/subject data/segmentation/background
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

import numpy as np
from PIL import Image


def _convert_split(subj: Path, bg: Path) -> int:
    (bg / "images").mkdir(parents=True, exist_ok=True)
    (bg / "masks").mkdir(parents=True, exist_ok=True)
    img_dir = subj / "images"
    n = 0
    for mp in sorted((subj / "masks").glob("*.png")):
        base = mp.stem
        img = next(
            (img_dir / f"{base}{e}" for e in (".jpg", ".jpeg", ".png") if (img_dir / f"{base}{e}").exists()),
            None,
        )
        if img is None:
            continue
        Image.fromarray(255 - np.asarray(Image.open(mp).convert("L"))).save(bg / "masks" / f"{base}.png")
        dst = bg / "images" / img.name
        if not dst.exists():
            try:
                os.symlink(os.path.relpath(img, dst.parent), dst)
            except OSError:
                Image.open(img).convert("RGB").save(dst)
        n += 1
    return n


def main() -> None:
    if len(sys.argv) != 3:
        raise SystemExit("usage: make_background_masks.py <subject root> <background root>")
    subj_root, bg_root = Path(sys.argv[1]), Path(sys.argv[2])
    total = 0
    for split in ("train", "val"):
        if (subj_root / split / "masks").is_dir():
            total += _convert_split(subj_root / split, bg_root / split)
    print(f"  background: {total} frames -> {bg_root}")


if __name__ == "__main__":
    main()
