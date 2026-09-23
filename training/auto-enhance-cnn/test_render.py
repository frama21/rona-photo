"""
Correctness checks for the PyTorch port of the app's Light + Color pass.

These assert properties that must hold if the transcription is faithful. Run them
before trusting any training run - a silent divergence here would train the model
against a transform the app does not actually perform.

    python test_render.py
"""

from __future__ import annotations

import torch

from lumen_render import (
    apply_light_color,
    kelvin_to_rgb,
    linear_to_srgb,
    srgb_to_linear,
    white_balance_gains,
)

NEUTRAL = {
    "exposure": 0.0, "contrast": 0.0, "highlights": 0.0, "shadows": 0.0,
    "whites": 0.0, "blacks": 0.0, "vibrance": 0.0, "saturation": 0.0,
    "temp": 5500.0, "tint": 0.0,
}


def params(b: int = 1, **over) -> dict[str, torch.Tensor]:
    vals = {**NEUTRAL, **over}
    return {k: torch.full((b, 1), float(v)) for k, v in vals.items()}


def check(name: str, cond: bool, detail: str = "") -> bool:
    print(f"{'PASS' if cond else 'FAIL'}  {name}{'  ' + detail if detail else ''}")
    return cond


def main() -> None:
    torch.manual_seed(0)
    ok = True
    img = torch.rand(2, 3, 32, 32)

    # --- sRGB round trip ---
    rt = linear_to_srgb(srgb_to_linear(img))
    ok &= check("srgb <-> linear round trip", torch.allclose(rt, img, atol=1e-5),
                f"max|d|={float((rt - img).abs().max()):.2e}")

    # --- WB is exactly neutral at the D55 reference (color.ts:65) ---
    g = white_balance_gains(torch.tensor([[5500.0]]), torch.tensor([[0.0]]))
    ok &= check("whiteBalanceGains(5500, 0) == (1,1,1)",
                torch.allclose(g.view(3), torch.ones(3), atol=1e-5),
                f"got={[round(float(v), 6) for v in g.view(3)]}")

    # --- Neutral parameters must be the identity edit ---
    out = apply_light_color(img, params(2))
    ok &= check("neutral params == identity", torch.allclose(out, img, atol=1e-4),
                f"max|d|={float((out - img).abs().max()):.2e}")

    # --- +1 EV doubles linear radiance (shaders.ts:265) ---
    mid = torch.full((1, 3, 8, 8), 0.5)
    up = apply_light_color(mid, params(1, exposure=1.0))
    expect = linear_to_srgb(srgb_to_linear(mid) * 2.0)
    ok &= check("+1 EV == x2 in linear", torch.allclose(up, expect, atol=1e-4),
                f"max|d|={float((up - expect).abs().max()):.2e}")

    # --- Direction checks ---
    dark = torch.full((1, 3, 8, 8), 0.2)
    ok &= check("positive exposure brightens",
                float(apply_light_color(dark, params(1, exposure=1.0)).mean()) > 0.2)
    ok &= check("negative exposure darkens",
                float(apply_light_color(dark, params(1, exposure=-1.0)).mean()) < 0.2)
    bright = torch.full((1, 3, 8, 8), 0.9)
    ok &= check("negative highlights pull highlights down",
                float(apply_light_color(bright, params(1, highlights=-100.0)).mean()) < 0.9)
    ok &= check("positive shadows lift shadows",
                float(apply_light_color(dark, params(1, shadows=100.0)).mean()) > 0.2)

    # --- Saturation on a grey image is a no-op (no chroma to scale) ---
    grey = torch.full((1, 3, 8, 8), 0.5)
    sat = apply_light_color(grey, params(1, saturation=100.0))
    ok &= check("saturation on grey is a no-op", torch.allclose(sat, grey, atol=1e-4))

    # --- Warmer temp must not equal neutral, and must move R/B oppositely ---
    warm = apply_light_color(grey, params(1, temp=8000.0))
    ok &= check("temp change alters the image", not torch.allclose(warm, grey, atol=1e-3))
    dr = float((warm[:, 0] - grey[:, 0]).mean())
    db = float((warm[:, 2] - grey[:, 2]).mean())
    ok &= check("temp shifts R and B in opposite directions", dr * db < 0,
                f"dR={dr:+.4f} dB={db:+.4f}")

    # --- Gradients must flow to every parameter (end-to-end training depends on it) ---
    p = {k: v.clone().requires_grad_(True) for k, v in params(1).items()}
    apply_light_color(torch.rand(1, 3, 16, 16), p).sum().backward()
    missing = [k for k, v in p.items()
               if v.grad is None or not torch.isfinite(v.grad).all()
               or float(v.grad.abs().sum()) == 0.0]
    ok &= check("all 10 params receive finite non-zero gradient",
                not missing, f"missing={missing}" if missing else "")

    # --- The default HSL-mixer pass clamps chromatic pixels before vibrance (shader) ---
    from lumen_render import _hsl_pass_clamp
    chroma = torch.tensor([1.3, 0.4, 0.2]).view(1, 3, 1, 1)
    grey = torch.tensor([1.3, 1.3, 1.3]).view(1, 3, 1, 1)
    ok &= check("HSL pass clamps a chromatic pixel > 1",
                torch.allclose(_hsl_pass_clamp(chroma), chroma.clamp(0, 1)))
    ok &= check("HSL pass leaves an achromatic pixel > 1 alone",
                torch.allclose(_hsl_pass_clamp(grey), grey))

    # --- Kelvin fit stays in range across the whole slider span ---
    ks = torch.linspace(2000, 50000, 64).view(-1, 1, 1, 1)
    rgbs = kelvin_to_rgb(ks)
    ok &= check("kelvin_to_rgb finite and in [0,1] across 2000..50000K",
                bool(torch.isfinite(rgbs).all() and (rgbs >= 0).all() and (rgbs <= 1).all()))

    print("\n" + ("ALL CHECKS PASSED" if ok else "SOME CHECKS FAILED"))
    raise SystemExit(0 if ok else 1)


if __name__ == "__main__":
    main()
