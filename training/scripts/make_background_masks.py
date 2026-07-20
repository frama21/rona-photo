#!/usr/bin/env python3
"""Create background-segmentation data by inverting subject (saliency) masks.

background mask = 255 − subject mask; images are reused (symlinked). This is why
Select Background is its own trained model, not a runtime inversion. Reads/writes
the flat ``images/`` + ``masks/`` layout SegmentationDataset expects.

    python make_background_masks.py data/segmentation/subject data/segmentation/background
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

import numpy as np
from PIL import Image


def main() -> None:
    if len(sys.argv) != 3:
        raise SystemExit("usage: make_background_masks.py <subject dir> <background dir>")
    subj, bg = Path(sys.argv[1]), Path(sys.argv[2])
    (bg / "images").mkdir(parents=True, exist_ok=True)
    (bg / "masks").mkdir(parents=True, exist_ok=True)

    img_dir = subj / "images"
    n = 0
    for mp in sorted((subj / "masks").glob("*.png")):
        base = mp.stem
        img = next(
            (img_dir / f"{base}{ext}" for ext in (".jpg", ".jpeg", ".png") if (img_dir / f"{base}{ext}").exists()),
            None,
        )
        if img is None:
            continue
        inv = 255 - np.asarray(Image.open(mp).convert("L"))
        Image.fromarray(inv).save(bg / "masks" / f"{base}.png")
        dst = bg / "images" / img.name
        if not dst.exists():
            try:
                os.symlink(os.path.relpath(img, dst.parent), dst)
            except OSError:
                Image.open(img).convert("RGB").save(dst)
        n += 1
    print(f"  background: {n} frames -> {bg}")


if __name__ == "__main__":
    main()
