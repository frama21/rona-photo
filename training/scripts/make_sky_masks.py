#!/usr/bin/env python3
"""Turn ADE20K (ADEChallengeData2016) into binary sky masks for the segmenter.

In the ADE20K 150-class scheme, **sky is class index 3**. For each annotation we
emit a mask that is white where the pixel is sky and black elsewhere, and copy
the matching photo into a flat ``<out>/images`` + ``<out>/masks`` layout (the
layout SegmentationDataset expects). Frames with < MIN_FRAC sky are skipped.

    python make_sky_masks.py ADEChallengeData2016 data/segmentation/sky
"""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image

SKY_CLASS = 3
MIN_FRAC = 0.02  # keep frames with at least ~2% sky pixels


def _convert(ade_root: Path, out_root: Path, ade_split: str) -> int:
    img_dir = ade_root / "images" / ade_split
    ann_dir = ade_root / "annotations" / ade_split
    out_img = out_root / "images"
    out_msk = out_root / "masks"
    out_img.mkdir(parents=True, exist_ok=True)
    out_msk.mkdir(parents=True, exist_ok=True)

    kept = 0
    for ann_path in sorted(ann_dir.glob("*.png")):
        ann = np.asarray(Image.open(ann_path))
        sky = ann == SKY_CLASS
        if sky.mean() < MIN_FRAC:
            continue
        base = ann_path.stem
        img_path = img_dir / f"{base}.jpg"
        if not img_path.exists():
            continue
        Image.open(img_path).convert("RGB").save(out_img / f"{base}.jpg")
        Image.fromarray((sky * 255).astype("uint8")).save(out_msk / f"{base}.png")
        kept += 1
    return kept


def main() -> None:
    if len(sys.argv) != 3:
        raise SystemExit("usage: make_sky_masks.py <ADEChallengeData2016 dir> <out dir>")
    ade_root = Path(sys.argv[1])
    out_root = Path(sys.argv[2])
    total = _convert(ade_root, out_root, "training") + _convert(ade_root, out_root, "validation")
    print(f"  sky: {total} frames -> {out_root}")


if __name__ == "__main__":
    main()
