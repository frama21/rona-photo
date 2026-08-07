"""
The auto-enhance CNN: image -> 10 Light/Color parameters.

A MobileNetV3-Small backbone (depthwise-separable convs, cheap under the WASM
execution provider that ``AISessionManager`` uses) with a small regression head.

Parameter budget, which is what keeps us inside the PRD's "~5MB" target for
FR-AI-001:

    features        ~0.93M
    head            ~0.15M
    ------------------------
    total           ~1.08M  ->  ~4.3MB fp32, ~2.2MB fp16, ~1.1MB int8

ImageNet normalisation is baked into ``forward`` on purpose: the exported ONNX
graph then accepts plain [0,1] RGB, so the TypeScript caller only has to resize
and transpose to CHW - no magic constants duplicated across the language boundary.
"""

from __future__ import annotations

import torch
from torch import Tensor, nn
from torchvision.models import MobileNet_V3_Small_Weights, mobilenet_v3_small

# Order is load-bearing: it defines the ONNX output vector layout and must match
# `AUTO_ENHANCE_PARAM_ORDER` on the TypeScript side.
PARAM_ORDER = [
    "exposure",
    "contrast",
    "highlights",
    "shadows",
    "whites",
    "blacks",
    "vibrance",
    "saturation",
    "temp",
    "tint",
]

# How each tanh output in [-1, 1] maps to app units.
#
# Slider ranges come from LIGHT_PARAMS / COLOR_PARAMS in
# src/entities/adjustment/model/defaults.ts. Where we use a narrower range than the
# slider allows it is noted - auto-enhance should not be producing ±5EV swings, and
# the tighter range makes the tanh saturate less often during training.
PARAM_SPEC: dict[str, dict] = {
    # slider is -5..+5 EV; auto stays inside ±3, well past anything Expert C needs
    "exposure":   {"kind": "symmetric", "scale": 3.0},
    "contrast":   {"kind": "symmetric", "scale": 100.0},
    "highlights": {"kind": "symmetric", "scale": 100.0},
    "shadows":    {"kind": "symmetric", "scale": 100.0},
    "whites":     {"kind": "symmetric", "scale": 100.0},
    "blacks":     {"kind": "symmetric", "scale": 100.0},
    "vibrance":   {"kind": "symmetric", "scale": 100.0},
    "saturation": {"kind": "symmetric", "scale": 100.0},
    # slider is 2000..50000K, neutral 5500. Piecewise so t=0 is exactly neutral and
    # the useful range matches what estimateAutoWB already clamps to (2500..20000).
    "temp":       {"kind": "piecewise", "neutral": 5500.0, "down": 3000.0, "up": 14500.0},
    # slider is -150..150; auto stays in ±100, as estimateAutoWB does
    "tint":       {"kind": "symmetric", "scale": 100.0},
}

IMAGENET_MEAN = (0.485, 0.456, 0.406)
IMAGENET_STD = (0.229, 0.224, 0.225)


def decode_params(raw: Tensor) -> dict[str, Tensor]:
    """
    Map the network's tanh outputs (B, 10) in [-1, 1] to app units.

    Returns a dict of (B, 1) tensors keyed by parameter name, ready for
    ``lumen_render.apply_light_color``.
    """
    out: dict[str, Tensor] = {}
    for i, name in enumerate(PARAM_ORDER):
        t = raw[:, i : i + 1]
        spec = PARAM_SPEC[name]
        if spec["kind"] == "symmetric":
            out[name] = t * spec["scale"]
        else:  # piecewise around a neutral point
            out[name] = spec["neutral"] + torch.where(
                t < 0, t * spec["down"], t * spec["up"]
            )
    return out


class AutoEnhanceNet(nn.Module):
    def __init__(self, pretrained: bool = True, head_dim: int = 256, dropout: float = 0.2):
        super().__init__()
        weights = MobileNet_V3_Small_Weights.IMAGENET1K_V1 if pretrained else None
        backbone = mobilenet_v3_small(weights=weights)

        self.features = backbone.features
        self.pool = nn.AdaptiveAvgPool2d(1)
        # Original classifier is 576->1024->1000; we use a much smaller 576->256->10.
        self.head = nn.Sequential(
            nn.Linear(576, head_dim),
            nn.Hardswish(inplace=True),
            nn.Dropout(dropout),
            nn.Linear(head_dim, len(PARAM_ORDER)),
            nn.Tanh(),
        )

        self.register_buffer(
            "norm_mean", torch.tensor(IMAGENET_MEAN).view(1, 3, 1, 1), persistent=False
        )
        self.register_buffer(
            "norm_std", torch.tensor(IMAGENET_STD).view(1, 3, 1, 1), persistent=False
        )

        # Start near "do nothing": a zero-init final layer means tanh(0)=0, so the
        # very first forward pass is the identity edit. Training then departs from
        # neutral rather than from a random (often wild) initial guess.
        nn.init.zeros_(self.head[-2].weight)
        nn.init.zeros_(self.head[-2].bias)

    def forward(self, x: Tensor) -> Tensor:
        """x: (B, 3, H, W) sRGB in [0, 1]. Returns (B, 10) in [-1, 1]."""
        x = (x - self.norm_mean) / self.norm_std
        x = self.features(x)
        x = self.pool(x).flatten(1)
        return self.head(x)


def count_parameters(model: nn.Module) -> int:
    return sum(p.numel() for p in model.parameters() if p.requires_grad)


def infer_head_dim(state: dict) -> int:
    """
    Recover ``head_dim`` from a checkpoint's state dict.

    The head is Linear(576, head_dim) -> ... -> Linear(head_dim, 10), so the first
    weight's row count is head_dim. Without this, loading a checkpoint trained with
    a non-default head_dim into a default-constructed model raises a size-mismatch -
    which is exactly what happens for any sweep run that varied it.
    """
    w = state.get("head.0.weight")
    return int(w.shape[0]) if w is not None else 256


def load_checkpoint(path, map_location="cpu") -> tuple[AutoEnhanceNet, dict]:
    """Build a model matching the checkpoint's architecture and load it."""
    import torch

    ckpt = torch.load(path, map_location=map_location)
    state = ckpt["model"] if "model" in ckpt else ckpt
    model = AutoEnhanceNet(pretrained=False, head_dim=infer_head_dim(state))
    model.load_state_dict(state)
    return model, ckpt
