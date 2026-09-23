"""
Photometric augmentation of the model's INPUT only (round 3, EVALUATION_AND_IMPROVEMENTS.md).

Why jittering the input is correct supervision here - and why an earlier comment in
dataset.py said the opposite:

The model is trained end-to-end through the renderer: loss = |render(input, params) - expert|.
The target is the expert's *image*, never a parameter vector. If the input is made 0.7 EV
darker, the expert image does not change; the parameters that reach it simply need +0.7 EV
more exposure, and the pixel loss teaches exactly that. So exposure / tone / saturation
jitter on the input is not label noise - it is more (input -> needed correction) examples,
which is precisely the skill Auto needs, and it widens the input distribution to cover the
brighter LibRaw auto-bright decodes and camera-finished JPEGs the app actually feeds the
model. (Jittering the *target*, or jittering both identically, would be the mistake.)

What is deliberately NOT here: white-balance jitter. The app's Auto never applies temp/tint
(owner rule: Auto = Light + Vibrance + Saturation), so the model cannot undo a colour cast
it was shown, and training it to see casts it cannot fix would only teach the other sliders
to compensate for them.

All ops work on (3, H, W) float tensors in [0, 1] and use the renderer's own sRGB transfer
functions, so "1 EV" means the same thing here as on the Exposure slider.
"""

from __future__ import annotations

import random
from dataclasses import dataclass

import torch
from torch import Tensor

from lumen_render import linear_to_srgb, luma, srgb_to_linear


@dataclass(frozen=True)
class PhotometricAug:
    """Strengths. Zero disables a component."""

    ev: float = 1.0          # exposure jitter, uniform in [-ev, +ev] EV (linear light)
    tone: float = 1.0        # 0..1 scale on the gamma / S-curve jitter
    sat: float = 0.15        # saturation jitter, uniform in [1-sat, 1+sat]

    def enabled(self) -> bool:
        return self.ev > 0 or self.tone > 0 or self.sat > 0


def shift_exposure(img: Tensor, ev: float) -> Tensor:
    """Exactly what the Exposure slider does: x 2^ev in linear light, then clip."""
    return linear_to_srgb(srgb_to_linear(img) * (2.0 ** ev)).clamp(0.0, 1.0)


def tone_curve(img: Tensor, gamma: float, s: float) -> Tensor:
    """
    A camera-JPEG-like global curve: a gamma (brightness distribution) plus a smooth S
    (contrast), both monotonic on [0, 1] so no information is scrambled, only re-spread.
    ``s`` in [-1, 1]; the S term is 0 at 0, 0.5 and 1.
    """
    # d/dx of the S term is at most 0.08 * 2pi * |s| ~= 0.5|s| < 1, so the curve stays
    # strictly increasing for |s| <= 1.
    x = img.clamp(0.0, 1.0) ** gamma
    return (x - s * 0.08 * torch.sin(2.0 * torch.pi * x)).clamp(0.0, 1.0)


def scale_saturation(img: Tensor, k: float) -> Tensor:
    y = luma(img)
    return (y + (img - y) * k).clamp(0.0, 1.0)


@dataclass(frozen=True)
class Draw:
    """One sample's random choices - drawn once, applied to every resolution of the input."""

    gamma: float = 1.0
    s: float = 0.0
    sat: float = 1.0
    ev: float = 0.0


def draw(aug: PhotometricAug, rng: random.Random) -> Draw:
    return Draw(
        # gamma in ~[0.8, 1.25] (log-symmetric), S strength in [-0.5, 0.5]
        gamma=2.0 ** rng.uniform(-0.32 * aug.tone, 0.32 * aug.tone) if aug.tone > 0 else 1.0,
        s=rng.uniform(-0.5, 0.5) * aug.tone if aug.tone > 0 else 0.0,
        sat=rng.uniform(1.0 - aug.sat, 1.0 + aug.sat) if aug.sat > 0 else 1.0,
        ev=rng.uniform(-aug.ev, aug.ev) if aug.ev > 0 else 0.0,
    )


def apply(img: Tensor, d: Draw) -> Tensor:
    """Re-renders the INPUT with drawn choices. Never call this on the target."""
    out = img
    if d.gamma != 1.0 or d.s != 0.0:
        out = tone_curve(out, d.gamma, d.s)
    if d.sat != 1.0:
        out = scale_saturation(out, d.sat)
    if d.ev != 0.0:
        out = shift_exposure(out, d.ev)
    return out
