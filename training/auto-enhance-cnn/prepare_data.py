"""
Fetch MIT-Adobe FiveK and build a compact training cache.

Two sources, both from MIT:

  * ``fivek_dataset.tar``       (~50.8 GB) - the raw DNG files, our model inputs
  * ``img/tiff16_{a,b,c,d,e}/<id>.tif`` - each expert's retouch, our supervision target

Expert C is the default and the de-facto standard target in the enhancement
literature (HDRNet, Deep Photo Enhancer, 3D-LUT all train against it), which keeps
results comparable to published work. ``--experts A,C,D`` caches more than one -
see ``dataset.py``'s module docstring for how a multi-expert cache is laid out, and
EVALUATION_AND_IMPROVEMENTS.md ("training data scale") for why this exists:
every training run so far used only 1 of the 5 available expert retouchings.

Decoding 5000 DNGs every epoch would be absurd, so this runs once and writes a
cache of downsampled sRGB pairs (~3 GB per expert instead of ~230 GB of source).
Training then reads only the cache.

Input rendering (round 3, EVALUATION_AND_IMPROVEMENTS.md): ``--input-render app`` (the
default) decodes each DNG exactly the way the app does before Auto sees it - LibRaw with
camera white balance, 8-bit sRGB, AHD, and auto-brightening ON (``decodeRawFull`` in
src/engine/codec/decode/raw-decoder.ts). ``flat`` is the old ``no_auto_bright`` render
every model up to r2_big was trained on; measured on 11 real RAWs it is up to 1.6 EV darker
(4.6 EV on one dark scene; identical when the frame already clips) than what the app feeds the model, so a flat-trained model is answering a different
question than the one it is asked in the app. Keep ``flat`` only to reproduce r2_big.
The choice is recorded in ``cache/cache_meta.json`` and a cache is never mixed.

Usage:
    python prepare_data.py --root ~/lumen-autoenhance/data --stage all
    python prepare_data.py --root ... --limit 200                # smaller subset
    python prepare_data.py --root ... --experts A,B,C,D,E         # 5x the targets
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
# FiveK's directory convention (EVALUATION_AND_IMPROVEMENTS.md "training data
# scale"): only tiff16_c/ (Expert C) was ever actually fetched and verified this
# project - a/b/d/e are inferred from that same convention, not independently
# confirmed. A wrong guess here fails closed: _fetch_one() treats a 404 as "missing
# target" (already-handled, already-reported), not a crash.
EXPERT_URL = "https://data.csail.mit.edu/graphics/fivek/img/tiff16_{expert_lower}/{stem}.tif"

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


def _fetch_one(stem: str, dest: Path, expert: str = "C") -> tuple[str, bool, int]:
    if dest.exists() and dest.stat().st_size > 0:
        return stem, True, dest.stat().st_size
    url = EXPERT_URL.format(expert_lower=expert.lower(), stem=stem)
    rc = subprocess.call(
        ["curl", "-fsSL", "--retry", "3", "--retry-delay", "3", "-m", "300",
         "-o", str(dest), url],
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


def _gt_filename(stem: str, expert: str) -> str:
    """
    {stem}_gt.png for Expert C, {stem}_gt_{expert}.png for everyone else - the same rule
    dataset.py reads with. (Before round 3 the plain name went to the *first-listed*
    expert, so ``--experts A,C`` would have stored Expert A's edits where the loader
    expects Expert C's.)
    """
    return f"{stem}_gt.png" if expert == "C" else f"{stem}_gt_{expert}.png"


def _decode_input(dng: Path, input_render: str):
    import rawpy

    with rawpy.imread(str(dng)) as r:
        if input_render == "flat":
            # The pre-round-3 render (r2_big): no auto-brightening at all.
            return r.postprocess(use_camera_wb=True, no_auto_bright=True, output_bps=8,
                                 output_color=rawpy.ColorSpace.sRGB)
        # "app": LibRaw defaults the app uses (useCameraWb, outputBps 8, userQual 3 = AHD),
        # auto-bright included - this is the image the app's Auto actually analyses.
        return r.postprocess(use_camera_wb=True, output_bps=8,
                             output_color=rawpy.ColorSpace.sRGB,
                             demosaic_algorithm=rawpy.DemosaicAlgorithm.AHD)


def _build_pair(stem: str, raw_dir: Path, tgt_dir: Path, out_dir: Path,
                experts: tuple[str, ...] = ("C",), fetch: bool = False,
                input_render: str = "app") -> int:
    """
    Build the cached input once and one target per requested expert.

    With ``fetch=True`` each expert's TIFF is downloaded here and deleted again as
    soon as its target is written. That matters: even a single expert's full set is
    ~150 GB (5000 x 30.1 MB) and would not co-exist with the 50 GB of raw DNGs on a
    250 GB disk, let alone several experts at once. Fetching per-image keeps peak
    disk usage at roughly (raw + cache + a handful of TIFFs in flight) regardless of
    how many experts are requested.

    Returns the number of experts (0..len(experts)) successfully cached for this
    stem, so a multi-expert run can report partial coverage per image instead of an
    all-or-nothing pass/fail.
    """
    import tifffile  # rawpy is imported inside _decode_input, per worker (not fork-safe)

    out_in = out_dir / f"{stem}_in.png"
    dng = raw_dir / f"{stem}.dng"
    if not dng.exists():
        return 0

    rgb = None  # decoded lazily, once, only if at least one target needs building
    ar_in = None
    done = 0

    for expert in experts:
        out_gt = out_dir / _gt_filename(stem, expert)
        if out_in.exists() and out_gt.exists():
            done += 1
            continue

        tif = tgt_dir / f"{stem}_{expert}.tif"
        fetched_here = False
        if fetch and not tif.exists():
            _, ok, _ = _fetch_one(stem, tif, expert)
            if not ok:
                continue
            fetched_here = True
        if not tif.exists():
            continue

        try:
            if rgb is None:
                rgb = _decode_input(dng, input_render)
                ar_in = rgb.shape[1] / rgb.shape[0]
                if not out_in.exists():
                    _resize_long_edge(rgb, CACHE_LONG_EDGE).save(out_in, optimize=True)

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
            ar_gt = gt.shape[1] / gt.shape[0]
            if abs(ar_in - ar_gt) / max(ar_in, ar_gt) > 0.02:
                continue

            _resize_long_edge(gt, CACHE_LONG_EDGE).save(out_gt, optimize=True)
            done += 1
        except Exception:
            out_gt.unlink(missing_ok=True)
        finally:
            if fetched_here:
                tif.unlink(missing_ok=True)

    if not out_in.exists():
        return 0
    return done


def stage_cache(root: Path, stems: list[str], workers: int, experts: tuple[str, ...] = ("C",),
                fetch: bool = True, input_render: str = "app") -> int:
    """
    Fused fetch + decode + cache. Each worker downloads its own Expert-{X} target(s),
    builds the pair(s), and deletes the TIFF(s), so download and RAW decode overlap
    and disk stays bounded regardless of how many experts are requested.
    """
    raw_dir, tgt_dir = root / "raw", root / "expert_targets"
    tgt_dir.mkdir(parents=True, exist_ok=True)
    out_dir = root / "cache"
    out_dir.mkdir(parents=True, exist_ok=True)
    from dataset import CACHE_META, read_cache_meta, write_cache_meta

    # Existing inputs are reused, so a cache must never switch input render midway:
    # half the pairs would silently come from a different decode.
    has_inputs = any(out_dir.glob("*_in.png"))
    prev = read_cache_meta(out_dir) if (has_inputs or (out_dir / CACHE_META).exists()) else None
    if prev is not None and prev.get("input_render") != input_render:
        sys.exit(f"{out_dir} was built with --input-render {prev.get('input_render')}; "
                 f"refusing to add {input_render} inputs to it. Use a fresh --root.")
    cached_experts = sorted(set(prev.get("experts", [])) | set(experts)) if prev else sorted(experts)
    write_cache_meta(out_dir, {"input_render": input_render, "experts": cached_experts,
                               "cache_long_edge": CACHE_LONG_EDGE})
    done_total = 0
    target_total = len(stems) * len(experts)
    # 'forkserver', not the default 'fork': rawpy warns that fork + OpenMP deadlocks,
    # and the forkserver parent stays small so workers start from a clean process.
    ctx = mp.get_context("forkserver")
    with cf.ProcessPoolExecutor(max_workers=workers, mp_context=ctx) as ex:
        futs = [ex.submit(_build_pair, s, raw_dir, tgt_dir, out_dir, experts, fetch, input_render)
                for s in stems]
        for f in tqdm(cf.as_completed(futs), total=len(futs), desc="fetch+cache"):
            # One bad image must not take down the whole run.
            try:
                done_total += f.result()
            except Exception as e:
                print(f"worker error: {type(e).__name__}: {e}", flush=True)
    skipped = target_total - done_total
    if skipped:
        # Named explicitly rather than silently shrinking the dataset.
        print(f"NOTE: {skipped}/{target_total} (stem, expert) targets skipped "
              f"(missing Expert-{{{','.join(experts)}}} target, or aspect ratio mismatch).")
    print(f"cached {done_total}/{target_total} (stem, expert) targets "
          f"across {len(stems)} stems x {len(experts)} expert(s) into {out_dir}")
    return done_total


# --------------------------------------------------------------------------------------
def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", type=Path, required=True)
    ap.add_argument("--stage", default="all",
                    choices=["all", "download", "extract", "cache"])
    ap.add_argument("--limit", type=int, default=0, help="cap number of images (0 = all)")
    ap.add_argument("--workers", type=int, default=8)
    ap.add_argument("--experts", default="C",
                    help="comma-separated FiveK experts to cache targets from, e.g. "
                         "'A,B,C,D,E' (default: 'C'). Expert C always writes the plain "
                         "{stem}_gt.png; every other expert writes {stem}_gt_{X}.png. "
                         "Re-running --stage cache with more experts adds to an existing "
                         "cache.")
    ap.add_argument("--input-render", choices=["app", "flat"], default="app",
                    help="how DNGs become model inputs: 'app' = the app's LibRaw decode "
                         "(auto-bright on; default), 'flat' = the no_auto_bright render "
                         "r2_big was trained on. See the module docstring.")
    ap.add_argument("--keep-intermediates", action="store_true",
                    help="keep raw/ and expert_targets/ after building the cache")
    args = ap.parse_args()
    experts = tuple(e.strip().upper() for e in args.experts.split(",") if e.strip())
    if not experts:
        raise SystemExit("--experts must name at least one expert letter")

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
        stage_cache(root, stems, workers=args.workers, experts=experts,
                    input_render=args.input_render)
        if not args.keep_intermediates:
            # The cache is all training needs; the ~230GB of source can go.
            for d in ("raw", "expert_targets"):
                shutil.rmtree(root / d, ignore_errors=True)
            (root / "fivek_dataset.tar").unlink(missing_ok=True)
            print("removed raw/, expert_targets/ and the source tar (cache retained)")


if __name__ == "__main__":
    main()
