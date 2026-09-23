"""
Metric implementations for the auto-enhance evaluation.

Everything is torch-only (no skimage/scipy) so it runs on the GPU in batches and
adds no dependencies beyond what training already needs.

Two families:

* **Image-space** - how close the rendered result is to Expert C: PSNR, SSIM,
  Delta-E76. These are the metrics that actually matter to a photo editor.
* **Parameter-space** - how close the predicted sliders are to a *reference* set
  of sliders. There is no ground-truth parameter vector in FiveK (only the expert's
  image), so the reference is recovered by optimising parameters through the same
  differentiable renderer until the render matches Expert C. See
  ``fit_reference_params``.
"""

from __future__ import annotations

import torch
import torch.nn.functional as F
from torch import Tensor

from lumen_render import apply_light_color
from model import PARAM_ORDER, decode_params


# --------------------------------------------------------------------------------------
# Image-space metrics
# --------------------------------------------------------------------------------------
def psnr(a: Tensor, b: Tensor, eps: float = 1e-10) -> Tensor:
    """Per-image PSNR in dB for [0,1] images. a, b: (B,3,H,W) -> (B,)"""
    mse = ((a - b) ** 2).flatten(1).mean(1)
    return 10.0 * torch.log10(1.0 / mse.clamp_min(eps))


def _gaussian_window(size: int, sigma: float, device, dtype) -> Tensor:
    coords = torch.arange(size, device=device, dtype=dtype) - (size - 1) / 2.0
    g = torch.exp(-(coords ** 2) / (2 * sigma ** 2))
    g = g / g.sum()
    return (g[:, None] @ g[None, :]).expand(3, 1, size, size).contiguous()


def ssim(a: Tensor, b: Tensor, window: int = 11, sigma: float = 1.5) -> Tensor:
    """Standard SSIM with an 11x11 gaussian window. a, b: (B,3,H,W) -> (B,)"""
    w = _gaussian_window(window, sigma, a.device, a.dtype)
    pad = window // 2
    mu_a = F.conv2d(a, w, padding=pad, groups=3)
    mu_b = F.conv2d(b, w, padding=pad, groups=3)
    mu_a2, mu_b2, mu_ab = mu_a * mu_a, mu_b * mu_b, mu_a * mu_b
    sa = F.conv2d(a * a, w, padding=pad, groups=3) - mu_a2
    sb = F.conv2d(b * b, w, padding=pad, groups=3) - mu_b2
    sab = F.conv2d(a * b, w, padding=pad, groups=3) - mu_ab
    c1, c2 = 0.01 ** 2, 0.03 ** 2
    m = ((2 * mu_ab + c1) * (2 * sab + c2)) / ((mu_a2 + mu_b2 + c1) * (sa + sb + c2))
    return m.flatten(1).mean(1)


def _srgb_to_lab(rgb: Tensor) -> Tensor:
    """sRGB [0,1] (B,3,H,W) -> CIE L*a*b* under D65."""
    lin = torch.where(rgb <= 0.04045, rgb / 12.92,
                      ((rgb.clamp_min(0) + 0.055) / 1.055) ** 2.4)
    r, g, b = lin[:, 0:1], lin[:, 1:2], lin[:, 2:3]
    x = 0.4124564 * r + 0.3575761 * g + 0.1804375 * b
    y = 0.2126729 * r + 0.7151522 * g + 0.0721750 * b
    z = 0.0193339 * r + 0.1191920 * g + 0.9503041 * b
    # D65 white point
    x, y, z = x / 0.95047, y / 1.00000, z / 1.08883

    def f(t: Tensor) -> Tensor:
        d = 6.0 / 29.0
        return torch.where(t > d ** 3, t.clamp_min(1e-8) ** (1.0 / 3.0),
                           t / (3 * d * d) + 4.0 / 29.0)

    fx, fy, fz = f(x), f(y), f(z)
    return torch.cat([116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)], dim=1)


def delta_e76(a: Tensor, b: Tensor) -> Tensor:
    """
    Mean CIE76 colour difference per image. a, b: (B,3,H,W) -> (B,)

    CIE76 (plain euclidean distance in Lab), not CIEDE2000 - simpler, and adequate
    for tracking relative improvement. Reported as such in the report so it is not
    mistaken for the newer standard.
    """
    la, lb = _srgb_to_lab(a), _srgb_to_lab(b)
    return ((la - lb) ** 2).sum(1).clamp_min(0).sqrt().flatten(1).mean(1)


def delta_e76_loss(a: Tensor, b: Tensor) -> Tensor:
    """
    Training-safe mean CIE76 over the batch (scalar). ``sqrt`` has an infinite gradient
    at 0, which a perfectly matched pixel hits, so a tiny epsilon keeps it finite. Scaled
    by 1/100 so it sits on the same order as the sRGB L1 term.
    """
    la, lb = _srgb_to_lab(a), _srgb_to_lab(b)
    return (((la - lb) ** 2).sum(1) + 1e-6).sqrt().mean() / 100.0


def delta_e2000(a: Tensor, b: Tensor) -> Tensor:
    """
    Mean CIEDE2000 colour difference per image (Sharma, Wu & Dalal 2005 formulation).
    a, b: (B,3,H,W) sRGB in [0,1] -> (B,). Reported next to CIE76 because it is the
    perceptual standard; CIE76 over-weights saturated blues/greens.
    """
    lab1, lab2 = _srgb_to_lab(a), _srgb_to_lab(b)
    L1, a1, b1 = lab1[:, 0], lab1[:, 1], lab1[:, 2]
    L2, a2, b2 = lab2[:, 0], lab2[:, 1], lab2[:, 2]
    C1 = torch.sqrt(a1 ** 2 + b1 ** 2 + 1e-12)
    C2 = torch.sqrt(a2 ** 2 + b2 ** 2 + 1e-12)
    Cbar = (C1 + C2) / 2
    G = 0.5 * (1 - torch.sqrt(Cbar ** 7 / (Cbar ** 7 + 25.0 ** 7)))
    a1p, a2p = (1 + G) * a1, (1 + G) * a2
    C1p = torch.sqrt(a1p ** 2 + b1 ** 2 + 1e-12)
    C2p = torch.sqrt(a2p ** 2 + b2 ** 2 + 1e-12)
    h1p = torch.remainder(torch.rad2deg(torch.atan2(b1, a1p)), 360.0)
    h2p = torch.remainder(torch.rad2deg(torch.atan2(b2, a2p)), 360.0)
    dLp = L2 - L1
    dCp = C2p - C1p
    dh = h2p - h1p
    dh = torch.where(dh > 180, dh - 360, torch.where(dh < -180, dh + 360, dh))
    dh = torch.where(C1p * C2p == 0, torch.zeros_like(dh), dh)
    dHp = 2 * torch.sqrt(C1p * C2p) * torch.sin(torch.deg2rad(dh / 2))
    Lbp = (L1 + L2) / 2
    Cbp = (C1p + C2p) / 2
    hsum = h1p + h2p
    hbp = torch.where((h1p - h2p).abs() > 180,
                      torch.where(hsum < 360, (hsum + 360) / 2, (hsum - 360) / 2), hsum / 2)
    hbp = torch.where(C1p * C2p == 0, hsum, hbp)
    T = (1 - 0.17 * torch.cos(torch.deg2rad(hbp - 30)) + 0.24 * torch.cos(torch.deg2rad(2 * hbp))
         + 0.32 * torch.cos(torch.deg2rad(3 * hbp + 6)) - 0.20 * torch.cos(torch.deg2rad(4 * hbp - 63)))
    dtheta = 30 * torch.exp(-(((hbp - 275) / 25) ** 2))
    Rc = 2 * torch.sqrt(Cbp ** 7 / (Cbp ** 7 + 25.0 ** 7))
    Sl = 1 + (0.015 * (Lbp - 50) ** 2) / torch.sqrt(20 + (Lbp - 50) ** 2)
    Sc = 1 + 0.045 * Cbp
    Sh = 1 + 0.015 * Cbp * T
    Rt = -torch.sin(torch.deg2rad(2 * dtheta)) * Rc
    de = torch.sqrt((dLp / Sl) ** 2 + (dCp / Sc) ** 2 + (dHp / Sh) ** 2
                    + Rt * (dCp / Sc) * (dHp / Sh) + 1e-12)
    return de.flatten(1).mean(1)


# --------------------------------------------------------------------------------------
# Regression metrics
# --------------------------------------------------------------------------------------
def r2_score(pred: Tensor, true: Tensor) -> Tensor:
    """
    Coefficient of determination per column. pred, true: (N, K) -> (K,)

    R2 = 1 - SS_res / SS_tot. Where a column of `true` is constant, SS_tot is 0 and
    R2 is undefined; NaN is returned there rather than a misleading 0 or 1.
    """
    ss_res = ((true - pred) ** 2).sum(0)
    ss_tot = ((true - true.mean(0, keepdim=True)) ** 2).sum(0)
    out = 1.0 - ss_res / ss_tot
    return torch.where(ss_tot > 1e-12, out, torch.full_like(out, float("nan")))


# --------------------------------------------------------------------------------------
# Reference parameter recovery
# --------------------------------------------------------------------------------------
def fit_reference_params(
    inp: Tensor, gt: Tensor, steps: int = 400, lr: float = 0.05, init: str = "zeros",
    active: list[str] | None = None,
) -> tuple[Tensor, Tensor]:
    """
    Recover the parameter vector that best reproduces ``gt`` from ``inp`` through
    the app's own renderer.

    FiveK gives us the expert's *image*, never their slider values, so parameter-space
    metrics need a reference. Optimising directly through the differentiable renderer
    gives the best parameters this transform can achieve for each image - i.e. the
    ceiling the CNN is being measured against, which is the fair comparison. Anything
    the renderer physically cannot express shows up as irreducible error for both.

    A cosine LR decay (0.05 -> ~0) replaces the earlier fixed-LR run: a constant
    lr=0.05 for the full 300 steps left visible residual oscillation late in the fit
    on some images (the fit was still hunting, not converged), which quietly widened
    whatever gap exists between "ceiling" and "model" in the report. This does not
    fix parameter-space non-uniqueness (see ``init``) - it only makes each individual
    fit converge more reliably to *a* good optimum.

    Convex? No - many parameter combinations render near-identically (the tone zones'
    smoothstep windows overlap: highlights/whites both touch the top of the range,
    shadows/blacks both touch the bottom), so this is a non-convex search that can
    land in different optima depending on ``init``. The returned final loss lets a
    caller flag images where the fit did not converge well; running twice with
    ``init="zeros"`` vs ``init="random"`` and comparing the two parameter vectors
    (see ``evaluate.py``'s identifiability check) quantifies how much that
    non-uniqueness actually moves the "reference" used for parameter-space metrics.

    Args:
        inp: (B,3,H,W) source images in [0,1]
        gt:  (B,3,H,W) Expert C targets in [0,1]
        init: "zeros" (the identity edit - deterministic, used as the default/primary
              reference) or "random" (small random init - used only to probe
              identifiability by comparing against a "zeros" fit on the same images).
        active: parameters the fit may move (default all 10). Pass the model's active
              set so the ceiling is the best *the app's Auto* could do - fitting temp/
              tint the app never applies would report an unreachable ceiling.
    Returns:
        (params, final_loss) - params: (B, 10) in app units, ordered by ``PARAM_ORDER``.
        final_loss: (B,) the L1 pixel loss each fit actually converged to, so a high
        value can be flagged as "ceiling estimate is unreliable for this image"
        rather than silently trusted.
    """
    b = inp.shape[0]
    if init == "zeros":
        raw = torch.zeros(b, len(PARAM_ORDER), device=inp.device, requires_grad=True)
    elif init == "random":
        raw = (torch.randn(b, len(PARAM_ORDER), device=inp.device) * 0.3).requires_grad_(True)
    else:
        raise ValueError(f"unknown init: {init!r}")

    mask = torch.tensor([1.0 if (active is None or k in active) else 0.0 for k in PARAM_ORDER],
                        device=inp.device).view(1, -1)
    opt = torch.optim.Adam([raw], lr=lr)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=steps)
    per_image_loss = None
    for _ in range(steps):
        opt.zero_grad(set_to_none=True)
        # tanh keeps the search inside the same range the model can express
        out = apply_light_color(inp, decode_params(torch.tanh(raw) * mask))
        per_image_loss = (out - gt).abs().flatten(1).mean(1)
        per_image_loss.mean().backward()
        opt.step()
        sched.step()
    with torch.no_grad():
        p = decode_params(torch.tanh(raw.detach()) * mask)
        final_loss = per_image_loss.detach()
    return torch.cat([p[k] for k in PARAM_ORDER], dim=1), final_loss


def params_to_matrix(p: dict[str, Tensor]) -> Tensor:
    """dict of (B,1) -> (B, 10) in PARAM_ORDER."""
    return torch.cat([p[k] for k in PARAM_ORDER], dim=1)
