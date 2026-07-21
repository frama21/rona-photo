#!/usr/bin/env python3
"""Preprocess SIDD RAW into packed-Bayer .npy pairs for SIDDRawDataset.

    python prep_sidd_raw.py val   <val_blocks_dir> <out_root>/val
    python prep_sidd_raw.py train <SIDD_Medium_Raw_dir> <out_root>/train

- ``val``   : ValidationNoisyBlocksRaw.mat + ValidationGtBlocksRaw.mat, each
              (40, 32, 256, 256) float32 [0,1] -> 1280 packed (4,128,128) pairs.
- ``train`` : SIDD-Medium Raw scene tree; pair every *_GT_RAW_*.MAT with its
              *_NOISY_RAW_*.MAT, pack the full Bayer -> (4, H/2, W/2) float16.

Writes ``<out>/noisy/<id>.npy`` and ``<out>/clean/<id>.npy``.
"""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import scipy.io as sio

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from lumen_ai_engine.datasets.sidd_raw import pack_bayer  # noqa: E402


def _save_pair(out: Path, name: str, noisy: np.ndarray, clean: np.ndarray, dtype) -> None:
    (out / "noisy").mkdir(parents=True, exist_ok=True)
    (out / "clean").mkdir(parents=True, exist_ok=True)
    np.save(out / "noisy" / f"{name}.npy", pack_bayer(noisy).astype(dtype))
    np.save(out / "clean" / f"{name}.npy", pack_bayer(clean).astype(dtype))


def prep_val(blocks_dir: Path, out: Path) -> int:
    n = sio.loadmat(blocks_dir / "ValidationNoisyBlocksRaw.mat")["ValidationNoisyBlocksRaw"]
    g = sio.loadmat(blocks_dir / "ValidationGtBlocksRaw.mat")["ValidationGtBlocksRaw"]
    s, b = n.shape[:2]
    k = 0
    for i in range(s):
        for j in range(b):
            _save_pair(out, f"{i:02d}_{j:02d}", n[i, j], g[i, j], np.float32)
            k += 1
    return k


def _load_raw_mat(path: Path) -> np.ndarray:
    """Return the raw Bayer 2D float array (H, W) from a SIDD *_RAW_*.MAT.

    SIDD-Medium full-res raw are MATLAB v7.3 (HDF5); the validation blocks are
    v5. h5py returns MATLAB arrays transposed, so we ``.T`` the v7.3 read to land
    in the same (H, W) orientation as the scipy-read val blocks — otherwise the
    packed 2x2 channel order would differ between train and val.
    """
    try:
        d = sio.loadmat(path)  # MATLAB v5
        cands = [
            v for k, v in d.items()
            if not k.startswith("__") and isinstance(v, np.ndarray) and v.ndim == 2 and v.size > 1024
        ]
    except NotImplementedError:  # MATLAB v7.3 (HDF5)
        import h5py

        with h5py.File(path, "r") as h:
            cands = [
                np.array(h[k]).T for k in h.keys()
                if not k.startswith("#") and getattr(h[k], "ndim", 0) == 2 and h[k].size > 1024
            ]
    if not cands:
        raise ValueError(f"no 2D raw array in {path.name}")
    arr = max(cands, key=lambda a: a.size).astype(np.float32)
    if arr.max() > 1.5:  # not normalised (rare) -> scale by max
        arr = arr / float(arr.max())
    return arr


def prep_train(medium_dir: Path, out: Path) -> int:
    gts = sorted(medium_dir.rglob("*_GT_RAW_*.MAT")) + sorted(medium_dir.rglob("*_GT_RAW_*.mat"))
    k = 0
    for gt in gts:
        noisy = Path(str(gt).replace("_GT_RAW_", "_NOISY_RAW_"))
        if not noisy.exists():
            continue
        try:
            _save_pair(out, gt.stem.replace("_GT_RAW_", "_"), _load_raw_mat(noisy), _load_raw_mat(gt), np.float16)
            k += 1
            if k % 25 == 0:
                print(f"  {k} scenes packed...", flush=True)
        except Exception as e:  # skip malformed scene, keep going
            print(f"  skip {gt.name}: {e}", flush=True)
    return k


def main() -> None:
    if len(sys.argv) != 4:
        raise SystemExit(__doc__)
    mode, src, dst = sys.argv[1], Path(sys.argv[2]), Path(sys.argv[3])
    n = prep_val(src, dst) if mode == "val" else prep_train(src, dst)
    print(f"{mode}: wrote {n} packed pairs -> {dst}")


if __name__ == "__main__":
    main()
