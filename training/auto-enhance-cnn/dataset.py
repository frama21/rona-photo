"""
Dataset over the cached (input, Expert-C) pairs produced by prepare_data.py.

The predicted parameters are *global*, so both tensors are whole-image resizes
rather than crops - a random crop would change the image statistics that determine
the correct exposure/WB, and the label would no longer match.

Two resolutions come out of each sample:
  * ``net``    (NET_SIZE)    - what the CNN sees
  * ``inp``/``gt`` (RENDER_SIZE) - what the differentiable renderer and loss use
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
        stem = self.stems[i]
        inp = Image.open(self.cache / f"{stem}_in.png").convert("RGB")
        gt = Image.open(self.cache / f"{stem}_gt.png").convert("RGB")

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
    """Stems that have both halves of the pair present."""
    cache = Path(cache_dir)
    stems = sorted(p.name[: -len("_in.png")] for p in cache.glob("*_in.png"))
    return [s for s in stems if (cache / f"{s}_gt.png").exists()]


def split_stems(stems: list[str], val_frac: float = 0.1, seed: int = 1234
                ) -> tuple[list[str], list[str]]:
    rng = random.Random(seed)
    shuffled = stems[:]
    rng.shuffle(shuffled)
    n_val = max(1, int(len(shuffled) * val_frac))
    return shuffled[n_val:], shuffled[:n_val]
