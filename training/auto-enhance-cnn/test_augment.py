"""
Checks for the round-3 additions: input augmentation, the three-way split, the model's
statistics branch and parameter mask, the heuristic port and the blend.

    python test_augment.py
"""

from __future__ import annotations

import random
import tempfile
from pathlib import Path

import numpy as np
import torch
from PIL import Image

import augment
from dataset import FiveKPairs, _split_key, filter_experts, split_stems, split_three
from heuristic import _js_round, compute_auto_enhance
from lumen_render import apply_light_color
from model import PARAM_ORDER, AutoEnhanceNet, parse_active


def check(name: str, cond: bool, detail: str = "") -> bool:
    print(f"{'PASS' if cond else 'FAIL'}  {name}{'  ' + detail if detail else ''}")
    return bool(cond)


NEUTRAL = {"exposure": 0.0, "contrast": 0.0, "highlights": 0.0, "shadows": 0.0, "whites": 0.0,
           "blacks": 0.0, "vibrance": 0.0, "saturation": 0.0, "temp": 5500.0, "tint": 0.0}


def main() -> None:
    torch.manual_seed(0)
    ok = True

    # --- exposure jitter is exactly the Exposure slider, so the renderer can undo it ----
    img = torch.rand(1, 3, 16, 16) * 0.4 + 0.1          # mid-tones: nothing clips at +-0.7 EV
    darker = augment.shift_exposure(img, -0.7)
    p = {k: torch.tensor([[v]]) for k, v in NEUTRAL.items()}
    p["exposure"] = torch.tensor([[0.7]])
    back = apply_light_color(darker, p)
    ok &= check("EV jitter is undone by the same Exposure move (supervision stays valid)",
                torch.allclose(back, img, atol=2e-3), f"max|d|={float((back - img).abs().max()):.2e}")

    # --- the tone curve is monotonic, so it re-spreads tones without scrambling them ---
    ramp = torch.linspace(0, 1, 512).view(1, 1, 1, -1).expand(1, 3, 1, 512)
    ok &= check("tone curve is monotonic at the strongest setting",
                all(bool((augment.tone_curve(ramp, g, s).diff(dim=-1) >= -1e-6).all())
                    for g in (0.8, 1.25) for s in (-0.5, 0.5)))

    # --- augmentation touches the input only, and both resolutions identically ---------
    with tempfile.TemporaryDirectory() as td:
        cache = Path(td)
        arr = (np.random.rand(64, 96, 3) * 255).astype(np.uint8)
        Image.fromarray(arr).save(cache / "x_in.png")
        Image.fromarray(arr).save(cache / "x_gt.png")
        # Same seed -> same flip/crop; the only difference is the photometric jitter.
        random.seed(3)
        geo = FiveKPairs(cache, ["x"], augment=True)[0]
        random.seed(3)
        aug = FiveKPairs(cache, ["x"], augment=True,
                         photometric=augment.PhotometricAug(ev=1.0, tone=1.0, sat=0.15))[0]
        ok &= check("target is never photometrically augmented", torch.equal(aug["gt"], geo["gt"]))
        ok &= check("input IS photometrically augmented", not torch.allclose(aug["inp"], geo["inp"]))
        small = torch.nn.functional.interpolate(aug["inp"][None], size=(224, 224), mode="bilinear",
                                                align_corners=False)[0]
        ok &= check("net and render inputs got the same draw (means agree)",
                    abs(float(small.mean()) - float(aug["net"].mean())) < 0.02)

    # --- three-way split -----------------------------------------------------------------
    stems = [f"img{i}" for i in range(50)] + [f"img{i}::A" for i in range(50)]
    tr, va, te = split_three(stems, 0.1, 0.1, seed=1234)
    b = lambda xs: {_split_key(s)[0] for s in xs}
    ok &= check("split_three: train/val/test base images are disjoint",
                not (b(tr) & b(va)) and not (b(tr) & b(te)) and not (b(va) & b(te)))
    ok &= check("split_three: nothing lost", len(tr) + len(va) + len(te) == len(stems))
    _, old_val = split_stems(stems, 0.1, seed=1234)
    ok &= check("split_three: test == the old two-way val set (r2_big numbers stay comparable)",
                set(te) == set(old_val))
    ok &= check("filter_experts keeps only the asked experts",
                all(_split_key(s)[1] == "A" for s in filter_experts(stems, ["A"]))
                and len(filter_experts(stems, ["C"])) == 50)

    # --- model: mask, histogram, contract ---------------------------------------------
    active = parse_active("light,vibsat")
    ok &= check("default Auto scope excludes temp/tint", "temp" not in active and "tint" not in active
                and len(active) == 8)
    m = AutoEnhanceNet(pretrained=False, stats=True, maxpool=True, active=active)
    with torch.no_grad():
        m.head[-2].bias.fill_(0.3)                      # non-zero outputs everywhere
        y = m(torch.rand(3, 3, 224, 224))
    idx = [PARAM_ORDER.index(k) for k in ("temp", "tint")]
    ok &= check("masked outputs are exactly 0", float(y[:, idx].abs().max()) == 0.0)
    ok &= check("active outputs are free", float(y[:, 0].abs().min()) > 0.1)
    h = m.stats(torch.rand(2, 3, 224, 224))
    ok &= check("soft luma histogram sums to 1", torch.allclose(h[:, :32].sum(1), torch.ones(2), atol=1e-4))

    # --- heuristic port ------------------------------------------------------------------
    ok &= check("JS Math.round semantics (halves go up)", _js_round(2.5) == 3 and _js_round(-2.5) == -2)
    dark = np.full((1000, 3), 30, np.uint8)
    hd = compute_auto_enhance(dark)
    ok &= check("heuristic brightens a dark frame", hd["exposure"] > 0.5, f"{hd}")
    bright = np.full((1000, 3), 250, np.uint8)
    ok &= check("heuristic never raises highlights", compute_auto_enhance(bright)["highlights"] <= 0)

    # --- blend matches the app's rule --------------------------------------------------
    from evaluate import blend
    hmat = torch.zeros(1, 10); cmat = torch.zeros(1, 10)
    e, hi = PARAM_ORDER.index("exposure"), PARAM_ORDER.index("highlights")
    hmat[0, e], cmat[0, e] = 1.0, 2.0
    hmat[0, hi], cmat[0, hi] = -5.0, 90.0
    out = blend(hmat, cmat, {"exposure": 0.58, "highlights": 0.12})
    ok &= check("blend: exposure moves 58% toward the CNN", abs(float(out[0, e]) - 1.58) < 1e-5)
    ok &= check("blend: highlights never above 0 (recovery only)", float(out[0, hi]) == 0.0)

    print("\n" + ("ALL CHECKS PASSED" if ok else "SOME CHECKS FAILED"))
    raise SystemExit(0 if ok else 1)


if __name__ == "__main__":
    main()
