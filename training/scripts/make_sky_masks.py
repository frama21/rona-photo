#!/usr/bin/env python3
"""ADE20K (ADEChallengeData2016) -> binary sky masks, split into train/val.

Sky is class index 3 in ADE20K. ADE's own training/validation splits map to our
train/ and val/ so the held-out set is a true generalization check. Output layout
matches SegmentationDataset: <out>/{train,val}/{images,masks}. Frames with
< MIN_FRAC sky are skipped.

    python make_sky_masks.py ADEChallengeData2016 data/segmentation/sky
"""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image

SKY_CLASS = 3
MIN_FRAC = 0.02


def _convert(ade_root: Path, out_split: Path, ade_split: str) -> int:
    img_dir = ade_root / "images" / ade_split
    ann_dir = ade_root / "annotations" / ade_split
    (out_split / "images").mkdir(parents=True, exist_ok=True)
    (out_split / "masks").mkdir(parents=True, exist_ok=True)
    kept = 0
    for ann_path in sorted(ann_dir.glob("*.png")):
        sky = np.asarray(Image.open(ann_path)) == SKY_CLASS
        if sky.mean() < MIN_FRAC:
            continue
        base = ann_path.stem
        img_path = img_dir / f"{base}.jpg"
        if not img_path.exists():
            continue
        Image.open(img_path).convert("RGB").save(out_split / "images" / f"{base}.jpg")
        Image.fromarray((sky * 255).astype("uint8")).save(out_split / "masks" / f"{base}.png")
        kept += 1
    return kept


def main() -> None:
    if len(sys.argv) != 3:
        raise SystemExit("usage: make_sky_masks.py <ADEChallengeData2016 dir> <out dir>")
    ade_root, out_root = Path(sys.argv[1]), Path(sys.argv[2])
    tr = _convert(ade_root, out_root / "train", "training")
    va = _convert(ade_root, out_root / "val", "validation")
    print(f"  sky: {tr} train + {va} val -> {out_root}")


if __name__ == "__main__":
    main()
