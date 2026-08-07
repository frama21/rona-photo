"""
Fetch MIT-Adobe FiveK and build a compact training cache.

Two sources, both from MIT:

  * ``fivek_dataset.tar``  (~50.8 GB) - the raw DNG files, our model inputs
  * ``img/tiff16_c/<id>.tif``          - Expert C's retouch, our supervision target

Expert C is the de-facto standard target in the enhancement literature (HDRNet,
Deep Photo Enhancer, 3D-LUT all train against it), which keeps our results
comparable to published work.

Decoding 5000 DNGs every epoch would be absurd, so this runs once and writes a
cache of downsampled sRGB pairs (~3 GB instead of ~230 GB). Training then reads
only the cache.

Usage:
    python prepare_data.py --root ~/lumen-autoenhance/data --stage all
    python prepare_data.py --root ... --stage targets --limit 200   # smaller subset
"""

from __future__ import annotations

import os

# Must be set before rawpy (and therefore libgomp) is imported in any worker.
# rawpy is built with OpenMP, which defaults to one thread per core. With N worker
# processes on a many-core box that becomes N x ncores threads - on a 192-core
# machine with 64 workers it tried to create ~12k threads and died with
# "libgomp: Thread creation failed: Resource temporarily unavailable".
# Each worker only decodes one image at a time, so per-worker OpenMP buys nothing.
os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
os.environ.setdefault("MKL_NUM_THREADS", "1")

import argparse
import concurrent.futures as cf
import multiprocessing as mp
import shutil
import subprocess
import sys
import tarfile
from pathlib import Path

import numpy as np
from PIL import Image
from tqdm import tqdm

FIVEK_TAR_URL = "https://data.csail.mit.edu/graphics/fivek/fivek_dataset.tar"
EXPERT_C_URL = "https://data.csail.mit.edu/graphics/fivek/img/tiff16_c/{stem}.tif"

CACHE_LONG_EDGE = 512  # plenty: the network sees 224px, the loss renders at <=512


# --------------------------------------------------------------------------------------
def sh(cmd: list[str]) -> int:
    print("+", " ".join(cmd), flush=True)
    return subprocess.call(cmd)


def stage_download_raw(root: Path) -> Path:
    """Resumable download of the 50.8 GB raw tar."""
    root.mkdir(parents=True, exist_ok=True)
    tar_path = root / "fivek_dataset.tar"
    # -C resumes a partial file, so an interrupted pull does not start over.
    rc = sh(["curl", "-L", "-C", "-", "--retry", "5", "--retry-delay", "10",
             "-o", str(tar_path), FIVEK_TAR_URL])
    if rc != 0:
        sys.exit(f"download failed (curl rc={rc})")
    return tar_path


def stage_extract(root: Path, tar_path: Path) -> list[Path]:
    raw_dir = root / "raw"
    raw_dir.mkdir(parents=True, exist_ok=True)
    existing = sorted(raw_dir.rglob("*.dng"))
    if existing:
        print(f"already extracted: {len(existing)} dng")
        return existing
    print("extracting (this takes a while)...", flush=True)
    with tarfile.open(tar_path) as tf:
        members = [m for m in tf.getmembers() if m.name.lower().endswith(".dng")]
        for m in tqdm(members, desc="extract"):
            m.name = Path(m.name).name  # flatten
            tf.extract(m, raw_dir)
    return sorted(raw_dir.rglob("*.dng"))


def _fetch_one(stem: str, dest: Path) -> tuple[str, bool, int]:
    if dest.exists() and dest.stat().st_size > 0:
        return stem, True, dest.stat().st_size
    rc = subprocess.call(
        ["curl", "-fsSL", "--retry", "3", "--retry-delay", "3", "-m", "300",
         "-o", str(dest), EXPERT_C_URL.format(stem=stem)],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    ok = rc == 0 and dest.exists() and dest.stat().st_size > 0
    if not ok and dest.exists():
        dest.unlink(missing_ok=True)
    return stem, ok, dest.stat().st_size if ok else 0


# --------------------------------------------------------------------------------------
def _resize_long_edge(arr: np.ndarray, long_edge: int) -> Image.Image:
    im = Image.fromarray(arr)
    w, h = im.size
    scale = long_edge / max(w, h)
    if scale < 1.0:
        im = im.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.LANCZOS)
    return im


def _build_pair(stem: str, raw_dir: Path, tgt_dir: Path, out_dir: Path,
                fetch: bool = False) -> bool:
    """
    Build one cached (input, target) pair.

    With ``fetch=True`` the Expert-C TIFF is downloaded here and deleted again as
    soon as the pair is written. That matters: the full Expert-C set is ~150 GB
    (5000 x 30.1 MB) and would not co-exist with the 50 GB of raw DNGs on a 250 GB
    disk. Fetching per-image keeps peak usage at roughly (raw + cache + a handful
    of TIFFs in flight).
    """
    import rawpy  # imported per-worker; rawpy is not fork-safe to share
    import tifffile

    out_in = out_dir / f"{stem}_in.png"
    out_gt = out_dir / f"{stem}_gt.png"
    if out_in.exists() and out_gt.exists():
        return True

    dng = raw_dir / f"{stem}.dng"
    tif = tgt_dir / f"{stem}.tif"
    if not dng.exists():
        return False

    fetched_here = False
    if fetch and not tif.exists():
        _, ok, _ = _fetch_one(stem, tif)
        if not ok:
            return False
        fetched_here = True
    if not tif.exists():
        return False

    try:
        with rawpy.imread(str(dng)) as r:
            # no_auto_bright is essential: rawpy's auto-brighten would silently apply
            # part of the correction we are trying to teach the model to predict.
            rgb = r.postprocess(
                use_camera_wb=True, no_auto_bright=True, output_bps=8,
                output_color=rawpy.ColorSpace.sRGB,
            )
        gt = tifffile.imread(str(tif))
        if gt.dtype == np.uint16:
            gt = (gt >> 8).astype(np.uint8)
        elif gt.dtype != np.uint8:
            gt = np.clip(gt, 0, 255).astype(np.uint8)
        if gt.ndim == 2:
            gt = np.stack([gt] * 3, axis=-1)
        gt = gt[..., :3]

        # Expert renditions are cropped/rotated relative to the raw in a handful of
        # cases; a mismatched aspect ratio means the pair is not pixel-aligned and
        # would teach the model nonsense, so drop it.
        ar_in = rgb.shape[1] / rgb.shape[0]
        ar_gt = gt.shape[1] / gt.shape[0]
        if abs(ar_in - ar_gt) / max(ar_in, ar_gt) > 0.02:
            return False

        _resize_long_edge(rgb, CACHE_LONG_EDGE).save(out_in, optimize=True)
        _resize_long_edge(gt, CACHE_LONG_EDGE).save(out_gt, optimize=True)
        return True
    except Exception:
        out_in.unlink(missing_ok=True)
        out_gt.unlink(missing_ok=True)
        return False
    finally:
        if fetched_here:
            tif.unlink(missing_ok=True)


def stage_cache(root: Path, stems: list[str], workers: int, fetch: bool = True) -> int:
    """
    Fused fetch + decode + cache. Each worker downloads its own Expert-C target,
    builds the pair, and deletes the TIFF, so download and RAW decode overlap and
    disk stays bounded.
    """
    raw_dir, tgt_dir = root / "raw", root / "expertC"
    tgt_dir.mkdir(parents=True, exist_ok=True)
    out_dir = root / "cache"
    out_dir.mkdir(parents=True, exist_ok=True)
    ok = 0
    # 'forkserver', not the default 'fork': rawpy warns that fork + OpenMP deadlocks,
    # and the forkserver parent stays small so workers start from a clean process.
    ctx = mp.get_context("forkserver")
    with cf.ProcessPoolExecutor(max_workers=workers, mp_context=ctx) as ex:
        futs = [ex.submit(_build_pair, s, raw_dir, tgt_dir, out_dir, fetch) for s in stems]
        for f in tqdm(cf.as_completed(futs), total=len(futs), desc="fetch+cache"):
            # One bad image must not take down the whole run.
            try:
                ok += bool(f.result())
            except Exception as e:
                print(f"worker error: {type(e).__name__}: {e}", flush=True)
    skipped = len(stems) - ok
    if skipped:
        # Named explicitly rather than silently shrinking the dataset.
        print(f"NOTE: {skipped}/{len(stems)} pairs skipped "
              f"(missing Expert-C target, or input/target aspect ratio mismatch).")
    print(f"cached {ok}/{len(stems)} pairs into {out_dir}")
    return ok


# --------------------------------------------------------------------------------------
def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", type=Path, required=True)
    ap.add_argument("--stage", default="all",
                    choices=["all", "download", "extract", "cache"])
    ap.add_argument("--limit", type=int, default=0, help="cap number of images (0 = all)")
    ap.add_argument("--workers", type=int, default=8)
    ap.add_argument("--keep-intermediates", action="store_true",
                    help="keep raw/ and expertC/ after building the cache")
    args = ap.parse_args()

    root: Path = args.root.expanduser()
    root.mkdir(parents=True, exist_ok=True)

    if args.stage in ("all", "download"):
        tar = stage_download_raw(root)
    else:
        tar = root / "fivek_dataset.tar"

    if args.stage in ("all", "extract"):
        dngs = stage_extract(root, tar)
    else:
        dngs = sorted((root / "raw").rglob("*.dng"))
    stems = [p.stem for p in dngs]
    if args.limit:
        stems = stems[: args.limit]
    print(f"{len(stems)} raw images")

    if args.stage in ("all", "cache"):
        stage_cache(root, stems, workers=args.workers)
        if not args.keep_intermediates:
            # The cache is all training needs; the ~230GB of source can go.
            for d in ("raw", "expertC"):
                shutil.rmtree(root / d, ignore_errors=True)
            (root / "fivek_dataset.tar").unlink(missing_ok=True)
            print("removed raw/, expertC/ and the source tar (cache retained)")


if __name__ == "__main__":
    main()
