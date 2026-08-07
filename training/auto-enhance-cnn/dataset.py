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

import random
from pathlib import Path

import torch
from PIL import Image
from torch.utils.data import Dataset

NET_SIZE = 224
RENDER_SIZE = 256


def _to_tensor(im: Image.Image) -> torch.Tensor:
    t = torch.frombuffer(im.tobytes(), dtype=torch.uint8).clone()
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
    def __init__(self, cache_dir: Path, stems: list[str], augment: bool = False,
                 crop_scale: tuple[float, float] = (0.6, 1.0)):
        self.cache = Path(cache_dir)
        self.stems = stems
        self.augment = augment
        self.crop_scale = crop_scale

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
            # The same parameter vector stays correct for the crop, so this adds
            # variety without corrupting the supervision signal (unlike exposure or
            # white-balance jitter, which would).
            # The cached pair can differ by +-1px from resize rounding, so the box is
            # taken inside the intersection to stay perfectly aligned.
            w = min(inp.width, gt.width)
            h = min(inp.height, gt.height)
            box = self._random_crop_box(w, h)
            inp = inp.crop(box)
            gt = gt.crop(box)

        return {
            "net": _to_tensor(inp.resize((NET_SIZE, NET_SIZE), Image.BILINEAR)),
            "inp": _to_tensor(inp.resize((RENDER_SIZE, RENDER_SIZE), Image.BILINEAR)),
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
