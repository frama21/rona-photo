"""
Python port of the app's instant Auto heuristic, ``computeAutoEnhance``
(src/features/ai/lib/auto-enhance.ts).

The app does not use the CNN alone: Light ▸ Auto blends each parameter as
``heuristic + trust x (cnn - heuristic)`` (``blendAutoEnhance`` / ``CNN_TRUST`` in
src/features/ai/lib/auto-enhance-cnn.ts). To evaluate - and tune - what actually ships,
``evaluate.py`` needs the heuristic too. KEEP THIS IN SYNC with the TypeScript: any change
to the thresholds there must be mirrored here, or the blend weights evaluate.py recommends
are fitted against a heuristic the app no longer runs.

White balance (temp/tint) is left out on purpose: the app's Auto never applies it.
"""

from __future__ import annotations

import math

import numpy as np
import torch
from torch import Tensor

from model import PARAM_ORDER


def _js_round(x: float) -> float:
    """JavaScript Math.round: halves go up (Python's round() is banker's rounding)."""
    return math.floor(x + 0.5)


def _clamp(x: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, x))


def _stats(rgb8: np.ndarray) -> dict:
    """``computeStats``: rgb8 is (N, 3) uint8, already sub-sampled like the app's 256px sample."""
    r, g, b = (rgb8[:, i].astype(np.float64) for i in range(3))
    n = len(r)
    # The app strides to <= 200k pixels; a 256px sample is far below that (stride 1).
    luma = np.floor(0.2126 * r + 0.7152 * g + 0.0722 * b + 0.5).astype(np.int64).clip(0, 255)
    hist = np.bincount(luma, minlength=256)
    cum = np.cumsum(hist)

    def pct(p: float) -> float:
        return float(np.searchsorted(cum, n * p, side="left")) / 255.0

    mx = np.maximum(np.maximum(r, g), b)
    mn = np.minimum(np.minimum(r, g), b)
    sat = np.where(mx == 0, 0.0, (mx - mn) / np.maximum(mx, 1e-12))
    return {
        "p1": pct(0.01), "p50": pct(0.5), "p99": pct(0.99),
        "shadow_clip": float(hist[0] + hist[1]) / n,
        "highlight_clip": float(hist[254] + hist[255]) / n,
        "sat_mean": float(sat.mean()),
    }


def compute_auto_enhance(rgb8: np.ndarray) -> dict[str, float]:
    """``computeAutoEnhance`` minus white balance. Returns app units."""
    s = _stats(rgb8)
    exposure = _clamp(math.floor(math.log2(0.45 / max(s["p50"], 0.02)) * 0.6 * 100 + 0.5) / 100, -1.5, 1.5)
    rng = max(s["p99"] - s["p1"], 0.05)
    contrast = _clamp(_js_round((0.82 - rng) * 80), -10, 35)
    highlights = _clamp(_js_round(-s["highlight_clip"] * 2200 - (15 if s["p99"] > 0.98 else 0)), -60, 0)
    shadows = _clamp(_js_round(s["shadow_clip"] * 1800 + (12 if s["p1"] < 0.02 else 0)), 0, 50)
    whites = _clamp(_js_round((0.97 - s["p99"]) * 60), -20, 20)
    blacks = _clamp(_js_round((0.03 - s["p1"]) * 60), -20, 20)
    vibrance = _clamp(_js_round((0.32 - s["sat_mean"]) * 90), 0, 30)
    return {"exposure": exposure, "contrast": contrast, "highlights": highlights,
            "shadows": shadows, "whites": whites, "blacks": blacks, "vibrance": vibrance}


def heuristic_batch(img: Tensor) -> Tensor:
    """
    (B, 3, H, W) sRGB [0,1] -> (B, 10) app-unit parameters in PARAM_ORDER, with every
    parameter the heuristic does not set at its neutral value (saturation 0, temp 5500,
    tint 0) - exactly what the app starts the blend from.
    """
    small = torch.nn.functional.interpolate(img, size=(256, 256), mode="bilinear",
                                            align_corners=False, antialias=True)
    rows = []
    for i in range(img.shape[0]):
        rgb8 = (small[i].permute(1, 2, 0).reshape(-1, 3).clamp(0, 1) * 255.0 + 0.5).floor()
        h = compute_auto_enhance(rgb8.to(torch.uint8).cpu().numpy())
        neutral = {"saturation": 0.0, "temp": 5500.0, "tint": 0.0}
        rows.append([float(h.get(k, neutral.get(k, 0.0))) for k in PARAM_ORDER])
    return torch.tensor(rows, dtype=img.dtype, device=img.device)
