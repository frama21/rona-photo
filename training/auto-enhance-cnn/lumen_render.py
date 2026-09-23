"""
Differentiable PyTorch port of LUMEN's Light + Color render pass.

This is a faithful transcription of the **GPU** path, which is the ground truth
for what users actually see:

  * ``FRAG_ADJUST`` main()   -> src/engine/render/shaders.ts (the ADJUST pass)
  * ``srgb2lin`` / ``lin2srgb`` / ``lumaOf`` / ``rgb2hsl``  -> same file, helper functions
  * ``whiteBalanceGains`` / ``kelvinToRgb``                 -> src/engine/codec/color/conversions.ts
  * parameter normalization                                 -> src/engine/render/webgl-renderer.ts

(Paths as of the v2.0.0 feature-based layout; the line numbers used to be quoted here
and went stale in the restructure, so re-diff against the shader when it changes.)

The CPU fallback (``applyAdjustmentsCPU``, engine/cpu-renderer.ts) differs from the
GPU path in three ways that matter here, and we deliberately follow the GPU:

  1. GPU clamps ``v`` to [0, 1.5] between the highlights and shadows steps; CPU does not.
  2. GPU vibrance uses ``satNow = ||v - luma||2``; CPU uses ``max(rgb) - min(rgb)``.
  3. GPU vibrance protects skin tones via ``hueWeight(hue, 35.0)``; CPU has no such term.

Every op here is elementwise and differentiable, so a CNN can be trained end-to-end
through this renderer rather than against pre-fitted parameter labels.

Only Light + Color are modelled. Dehaze, colour grading and the LUT are identity at
their defaults. The HSL mixer is *almost* identity at its defaults: the shader still
runs ``hsl2rgb(rgb2hsl(clamp(v, 0, 1)))`` for every pixel whose HSL saturation is above
0.01, which clamps those pixels into [0, 1] before vibrance/saturation. That clamp is
reproduced in ``_hsl_pass_clamp`` (it was missing before round 3 - see
EVALUATION_AND_IMPROVEMENTS.md).
"""

from __future__ import annotations

import torch
from torch import Tensor

# Rec.709 luma weights - shaders.ts, conversions.ts
LUMA_W = (0.2126, 0.7152, 0.0722)

_EPS = 1e-6


# --------------------------------------------------------------------------------------
# Colour-space helpers
# --------------------------------------------------------------------------------------
def srgb_to_linear(c: Tensor) -> Tensor:
    """shaders.ts / conversions.ts."""
    # Sanitize the base of the pow so the untaken branch cannot emit NaN gradients.
    hi = ((c.clamp_min(0.0) + 0.055) / 1.055) ** 2.4
    return torch.where(c <= 0.04045, c / 12.92, hi)


def linear_to_srgb(c: Tensor) -> Tensor:
    """shaders.ts - note the clamp to >= 0 happens *inside* on the GPU."""
    c = c.clamp_min(0.0)
    hi = 1.055 * c.clamp_min(_EPS) ** (1.0 / 2.4) - 0.055
    return torch.where(c <= 0.0031308, c * 12.92, hi)


def luma(v: Tensor) -> Tensor:
    """Rec.709 luma over dim -3 (C), keepdim so it broadcasts back over RGB."""
    w = torch.tensor(LUMA_W, dtype=v.dtype, device=v.device).view(3, 1, 1)
    return (v * w).sum(dim=-3, keepdim=True)


def smoothstep(e0: float, e1: float, x: Tensor) -> Tensor:
    t = ((x - e0) / (e1 - e0)).clamp(0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def rgb_to_hue(v: Tensor) -> Tensor:
    """
    Hue in degrees [0, 360), matching ``rgb2hsl``.

    Only the hue channel is needed - it feeds the vibrance skin-tone guard.
    """
    c = v.clamp(0.0, 1.0)
    r, g, b = c[..., 0:1, :, :], c[..., 1:2, :, :], c[..., 2:3, :, :]
    mx = c.amax(dim=-3, keepdim=True)
    mn = c.amin(dim=-3, keepdim=True)
    d = (mx - mn).clamp_min(_EPS)

    h_r = torch.remainder((g - b) / d + torch.where(g < b, 6.0, 0.0), 6.0)
    h_g = (b - r) / d + 2.0
    h_b = (r - g) / d + 4.0

    h = torch.where(mx == r, h_r, torch.where(mx == g, h_g, h_b)) * 60.0
    # Achromatic pixels report hue 0, as rgb2hsl does when mx - mn < 1e-6.
    return torch.where((mx - mn) < _EPS, torch.zeros_like(h), h)


def hue_weight(hue: Tensor, center: float, width: float = 35.0) -> Tensor:
    """shaders.ts - gaussian falloff on the circular hue distance."""
    d = (torch.remainder(hue - center + 180.0, 360.0) - 180.0).abs()
    return torch.exp(-(d * d) / (2.0 * width * width))


def _hsl_pass_clamp(v: Tensor) -> Tensor:
    """
    What the default-valued HSL mixer pass does to the image (shaders.ts, "HSL color
    mixer"): pixels whose ``rgb2hsl(clamp(v))`` saturation exceeds 0.01 come back as
    ``clamp(v, 0, 1)``; achromatic ones pass through untouched (they can still be > 1).
    """
    c = v.clamp(0.0, 1.0)
    mx = c.amax(dim=-3, keepdim=True)
    mn = c.amin(dim=-3, keepdim=True)
    d = mx - mn
    l = (mx + mn) * 0.5
    s = torch.where(l > 0.5, d / (2.0 - mx - mn).clamp_min(_EPS), d / (mx + mn).clamp_min(_EPS))
    s = torch.where(d < _EPS, torch.zeros_like(s), s)
    return torch.where(s > 0.01, c, v)


# --------------------------------------------------------------------------------------
# White balance
# --------------------------------------------------------------------------------------
def kelvin_to_rgb(kelvin: Tensor) -> Tensor:
    """
    Tanner Helland Planckian fit - conversions.ts.

    ``kelvin`` is (B, 1, 1, 1); returns (B, 3, 1, 1) normalised to 0..1.

    Both branches of every ``where`` are evaluated, so the inputs to ``log`` and ``pow``
    are clamped away from their singularities first - otherwise the untaken branch
    produces NaNs that poison the gradient even where it is masked out.
    """
    t = kelvin.clamp(1000.0, 40000.0) / 100.0  # note: conversions.ts caps at 40000, slider goes to 50000

    lo = t <= 66.0

    # --- t <= 66 branch ---
    r_lo = torch.full_like(t, 255.0)
    g_lo = (99.4708025861 * torch.log(t.clamp_min(_EPS)) - 161.1195681661).clamp(0.0, 255.0)
    b_lo = torch.where(
        t <= 19.0,
        torch.zeros_like(t),
        (138.5177312231 * torch.log((t - 10.0).clamp_min(_EPS)) - 305.0447927307).clamp(0.0, 255.0),
    )

    # --- t > 66 branch ---
    tm60 = (t - 60.0).clamp_min(_EPS)
    r_hi = (329.698727446 * tm60 ** (-0.1332047592)).clamp(0.0, 255.0)
    g_hi = (288.1221695283 * tm60 ** (-0.0755148492)).clamp(0.0, 255.0)
    b_hi = torch.full_like(t, 255.0)

    r = torch.where(lo, r_lo, r_hi)
    g = torch.where(lo, g_lo, g_hi)
    b = torch.where(lo, b_lo, b_hi)
    return torch.cat([r, g, b], dim=-3) / 255.0


def white_balance_gains(temp: Tensor, tint: Tensor) -> Tensor:
    """
    conversions.ts. ``temp`` / ``tint`` are (B, 1); returns (B, 3, 1, 1) gains.

    Reference is D55 (5500K), and the result is luminance-normalised, so
    ``(5500, 0)`` yields exactly ``(1, 1, 1)``.
    """
    b = temp.shape[0]
    ref = kelvin_to_rgb(torch.full_like(temp, 5500.0).view(b, 1, 1, 1)).view(b, 3)
    tgt = kelvin_to_rgb(temp.view(b, 1, 1, 1)).view(b, 3)

    gains = ref / tgt.clamp_min(_EPS)
    r, g, bl = gains[:, 0:1], gains[:, 1:2], gains[:, 2:3]

    tint_amount = (tint.clamp(-150.0, 150.0) / 150.0).view(b, 1)
    # conversions.ts writes this as `1 + abs(t)*0.25` then divides or multiplies by branch.
    # Expanding abs() per branch is algebraically identical but differentiable at t=0:
    # torch's abs() has subgradient 0 there, which would zero out tint's gradient
    # exactly where training starts (tanh(0) -> tint = 0) and it would never learn.
    # Both one-sided derivatives of the true function at 0 are -0.25*g, and this form
    # reproduces that.
    #   t >= 0 -> scale = 1 + 0.25t, gains divided  (magenta, G down)
    #   t <  0 -> scale = 1 - 0.25t, gains multiplied (green, G up)
    g = torch.where(
        tint_amount > 0,
        g / (1.0 + tint_amount * 0.25),
        g * (1.0 - tint_amount * 0.25),
    )

    out = torch.cat([r, g, bl], dim=1)
    lum = (
        LUMA_W[0] * out[:, 0:1] + LUMA_W[1] * out[:, 1:2] + LUMA_W[2] * out[:, 2:3]
    ).clamp_min(_EPS)
    return (out / lum).view(b, 3, 1, 1)


# --------------------------------------------------------------------------------------
# The render pass
# --------------------------------------------------------------------------------------
def apply_light_color(img: Tensor, p: dict[str, Tensor]) -> Tensor:
    """
    Apply Light + Color to an sRGB image, exactly as ``FRAG_ADJUST`` does.

    Args:
        img: (B, 3, H, W) sRGB in [0, 1].
        p:   dict of (B, 1) tensors in **app units** -
             exposure in EV, temp in Kelvin, tint in -150..150,
             everything else in -100..100.

    Returns:
        (B, 3, H, W) sRGB in [0, 1].
    """
    b = img.shape[0]

    def s(name: str) -> Tensor:
        """Slider value normalised to [-1, 1] and shaped to broadcast."""
        return (p[name] / 100.0).view(b, 1, 1, 1)

    exposure = p["exposure"].view(b, 1, 1, 1)

    # --- White balance & exposure, in linear light ---
    lin = srgb_to_linear(img) * white_balance_gains(p["temp"], p["tint"]) * torch.exp2(exposure)
    v = linear_to_srgb(lin)

    # --- Tone weights from the sRGB-encoded luma ---
    # Computed ONCE, shared by all four tone ops - not recomputed between steps.
    L = luma(v)
    hw = smoothstep(0.45, 0.95, L)
    sw = 1.0 - smoothstep(0.05, 0.55, L)
    ww = smoothstep(0.65, 1.00, L)
    bw = 1.0 - smoothstep(0.00, 0.35, L)

    # --- Tone, in this exact order ---
    v = v + s("highlights") * hw * 0.40 * (1.0 - v)
    v = v.clamp(0.0, 1.5)                                    # GPU-only; CPU path lacks this
    v = v + s("shadows") * sw * 0.35 * (1.0 - v)
    v = v * (1.0 + s("whites") * 0.30 * ww)
    v = v + s("blacks") * bw * 0.30 * v

    # --- Contrast S-curve around 0.5 ---
    k = s("contrast") * 0.9
    t = v.clamp(0.0, 1.0)
    v = t + k * (t - 0.5) * (1.0 - (2.0 * t - 1.0).abs()) * 1.3

    # --- HSL mixer at defaults: clamps chromatic pixels (see _hsl_pass_clamp) ---
    v = _hsl_pass_clamp(v)

    # --- Vibrance & saturation ---
    l3 = luma(v)
    sat_now = torch.linalg.vector_norm(v - l3, dim=-3, keepdim=True)
    vib_weight = 1.0 - (sat_now * 2.2).clamp(0.0, 1.0)
    skin = hue_weight(rgb_to_hue(v), 35.0)
    vib = s("vibrance") * vib_weight * (1.0 - skin * 0.7)
    v = l3 + (v - l3) * (1.0 + vib * 1.2 + s("saturation"))

    return v.clamp(0.0, 1.0)
