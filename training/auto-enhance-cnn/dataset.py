"""
Dataset over the cached (input, Expert-X) pairs produced by prepare_data.py.

The predicted parameters are *global*, so both tensors are whole-image resizes
rather than crops - a random crop would change the image statistics that determine
the correct exposure/WB, and the label would no longer match.

Two resolutions come out of each sample:
  * ``net``    (NET_SIZE)    - what the CNN sees
  * ``inp``/``gt`` (RENDER_SIZE) - what the differentiable renderer and loss use

Multi-expert support (EVALUATION_AND_IMPROVEMENTS.md "training data scale"):
FiveK ships 5 independent experts' retouching of every photo; this project only
ever trained against Expert C. ``prepare_data.py --experts A,C,D`` can cache more
than one, and this module stays backward compatible with a plain Expert-C-only
cache by encoding the "which expert" question in the stem string itself rather
than changing any function's return type:

    "a0001-jmac_DSC1459"          -> {stem}_in.png / {stem}_gt.png   (the default,
                                       byte-for-byte how every prior run looked)
    "a0001-jmac_DSC1459::A"       -> {stem}_in.png / {stem}_gt_A.png (opt-in extra)

So a cache built with only ``--experts C`` produces exactly the old filenames and
``discover_stems`` returns plain strings exactly as before - nothing downstream
(train.py, evaluate.py) needs to know multi-expert caches exist at all.
"""

from __future__ import annotations

import json
import random
from pathlib import Path

import torch
from PIL import Image
from torch.utils.data import Dataset

import augment as aug_mod

NET_SIZE = 224
RENDER_SIZE = 256

CACHE_META = "cache_meta.json"


def read_cache_meta(cache_dir: Path) -> dict:
    """
    What prepare_data.py recorded about how this cache was built. Caches from before
    round 3 have no meta file; they were all built with ``no_auto_bright`` ("flat").
    """
    p = Path(cache_dir) / CACHE_META
    if p.exists():
        return json.loads(p.read_text())
    return {"input_render": "flat", "experts": ["C"], "note": "pre-round-3 cache (no meta file)"}


def write_cache_meta(cache_dir: Path, meta: dict) -> None:
    (Path(cache_dir) / CACHE_META).write_text(json.dumps(meta, indent=2))


def _to_tensor(im: Image.Image) -> torch.Tensor:
    t = torch.frombuffer(bytearray(im.tobytes()), dtype=torch.uint8)
    return t.view(im.size[1], im.size[0], 3).permute(2, 0, 1).float() / 255.0


def _split_key(key: str) -> tuple[str, str]:
    """'{base}' -> (base, 'C'); '{base}::{expert}' -> (base, expert)."""
    if "::" in key:
        base, expert = key.split("::", 1)
        return base, expert
    return key, "C"


def _gt_filename(base: str, expert: str) -> str:
    return f"{base}_gt.png" if expert == "C" else f"{base}_gt_{expert}.png"


class FiveKPairs(Dataset):
    """
    ``photometric`` (train only) re-renders the INPUT - never the target - with the
    random exposure / tone / saturation changes described in augment.py.
    """

    def __init__(self, cache_dir: Path, stems: list[str], augment: bool = False,
                 crop_scale: tuple[float, float] = (0.6, 1.0),
                 photometric: "aug_mod.PhotometricAug | None" = None):
        self.cache = Path(cache_dir)
        self.stems = stems
        self.augment = augment
        self.crop_scale = crop_scale
        self.photometric = photometric if (augment and photometric and photometric.enabled()) else None

    def __len__(self) -> int:
        return len(self.stems)

    def _random_crop_box(self, w: int, h: int) -> tuple[int, int, int, int]:
        s = random.uniform(*self.crop_scale)
        ar = random.uniform(0.9, 1.1)
        cw = min(w, max(8, int(round(w * s * ar))))
        ch = min(h, max(8, int(round(h * s / ar))))
        x = random.randint(0, w - cw)
        y = random.randint(0, h - ch)
        return x, y, x + cw, y + ch

    def __getitem__(self, i: int) -> dict[str, torch.Tensor]:
        base, expert = _split_key(self.stems[i])
        inp = Image.open(self.cache / f"{base}_in.png").convert("RGB")
        gt = Image.open(self.cache / _gt_filename(base, expert)).convert("RGB")

        if self.augment:
            if random.random() < 0.5:
                inp = inp.transpose(Image.FLIP_LEFT_RIGHT)
                gt = gt.transpose(Image.FLIP_LEFT_RIGHT)
            # Crop augmentation is label-preserving here, which is not obvious:
            # apply_light_color is a *pixel-wise global* function, so if
            # gt = f(inp, params) then gt[box] = f(inp[box], params) for any box.
            # The same parameter vector stays correct for the crop. (Photometric
            # jitter of the input is ALSO valid supervision - it changes which
            # correction is needed, and the pixel loss teaches that - see augment.py.
            # An earlier version of this comment claimed the opposite.)
            # The cached pair can differ by +-1px from resize rounding, so the box is
            # taken inside the intersection to stay perfectly aligned.
            w = min(inp.width, gt.width)
            h = min(inp.height, gt.height)
            box = self._random_crop_box(w, h)
            inp = inp.crop(box)
            gt = gt.crop(box)

        net = _to_tensor(inp.resize((NET_SIZE, NET_SIZE), Image.BILINEAR))
        inp_t = _to_tensor(inp.resize((RENDER_SIZE, RENDER_SIZE), Image.BILINEAR))
        if self.photometric is not None:
            # One draw, applied to both resolutions: the network must see the same
            # photo the renderer will edit.
            d = aug_mod.draw(self.photometric, random)
            net, inp_t = aug_mod.apply(net, d), aug_mod.apply(inp_t, d)
        return {
            "net": net,
            "inp": inp_t,
            "gt": _to_tensor(gt.resize((RENDER_SIZE, RENDER_SIZE), Image.BILINEAR)),
        }


def discover_stems(cache_dir: Path) -> list[str]:
    """
    Keys with both halves of a pair present - plain "{base}" for Expert C (the
    default; identical to every prior version of this function), plus
    "{base}::{expert}" for any additional experts prepare_data.py cached.
    """
    cache = Path(cache_dir)
    bases = sorted(p.name[: -len("_in.png")] for p in cache.glob("*_in.png"))
    keys: list[str] = []
    for base in bases:
        if (cache / f"{base}_gt.png").exists():
            keys.append(base)
        for gt_path in sorted(cache.glob(f"{base}_gt_*.png")):
            expert = gt_path.stem.rsplit("_gt_", 1)[1]
            keys.append(f"{base}::{expert}")
    return keys


def split_stems(stems: list[str], val_frac: float = 0.1, seed: int = 1234
                ) -> tuple[list[str], list[str]]:
    """
    Splits by *base image*, not by key: every expert's version of the same source
    photo must land in the same split. Without this, a multi-expert cache would let
    the model see e.g. Expert A's crop of a photo in training and Expert C's crop of
    the *same* photo in validation - answering from memory, not generalising.
    """
    bases = sorted({_split_key(s)[0] for s in stems})
    rng = random.Random(seed)
    shuffled = bases[:]
    rng.shuffle(shuffled)
    n_val = max(1, int(len(shuffled) * val_frac))
    val_bases = set(shuffled[:n_val])
    tr = [s for s in stems if _split_key(s)[0] not in val_bases]
    va = [s for s in stems if _split_key(s)[0] in val_bases]
    return tr, va


def split_three(stems: list[str], val_frac: float = 0.1, test_frac: float = 0.1,
                seed: int = 1234) -> tuple[list[str], list[str], list[str]]:
    """
    train / val / test, grouped by base image like ``split_stems``.

    Val drives early stopping and model selection; test is only ever used for the
    reported numbers - reporting on the selection split is optimistically biased,
    which is how every report before round 3 was produced.

    The test split is the FIRST ``test_frac`` of the same seeded shuffle ``split_stems``
    uses, so with the defaults it is exactly the image set r2_big was validated on:
    new test numbers are directly comparable to the published r2_big table (while
    r2_big itself is still optimistic on it - it was selected there).
    """
    bases = sorted({_split_key(s)[0] for s in stems})
    rng = random.Random(seed)
    shuffled = bases[:]
    rng.shuffle(shuffled)
    n_test = max(1, int(len(shuffled) * test_frac))
    n_val = max(1, int(len(shuffled) * val_frac))
    test_bases = set(shuffled[:n_test])
    val_bases = set(shuffled[n_test:n_test + n_val])
    tr = [s for s in stems if _split_key(s)[0] not in test_bases | val_bases]
    va = [s for s in stems if _split_key(s)[0] in val_bases]
    te = [s for s in stems if _split_key(s)[0] in test_bases]
    return tr, va, te


def filter_experts(stems: list[str], experts: list[str] | None) -> list[str]:
    """Keep only keys from the given experts (None = all cached experts)."""
    if not experts:
        return stems
    want = {e.upper() for e in experts}
    return [s for s in stems if _split_key(s)[1] in want]
