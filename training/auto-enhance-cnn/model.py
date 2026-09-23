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

# Which outputs the model is allowed to use. The app's Auto applies Light + Vibrance +
# Saturation only - never temp/tint - so a model that also predicts white balance
# learns Light values that assume a WB correction the app will not make. Masked
# outputs are exactly 0 (neutral) in training AND in the exported graph, so the ONNX
# contract (10 outputs, PARAM_ORDER) is unchanged.
PARAM_GROUPS: dict[str, list[str]] = {
    "light": ["exposure", "contrast", "highlights", "shadows", "whites", "blacks"],
    "vibsat": ["vibrance", "saturation"],
    "wb": ["temp", "tint"],
}
DEFAULT_ACTIVE = "light,vibsat"  # = the app's Auto scope


def parse_active(spec: str) -> list[str]:
    """'light,vibsat' -> the parameter names, in PARAM_ORDER. 'all' = all 10."""
    if spec.strip() == "all":
        return list(PARAM_ORDER)
    names: set[str] = set()
    for part in spec.split(","):
        part = part.strip()
        if part in PARAM_GROUPS:
            names |= set(PARAM_GROUPS[part])
        elif part in PARAM_ORDER:
            names.add(part)
        elif part:
            raise ValueError(f"unknown parameter or group: {part!r}")
    return [n for n in PARAM_ORDER if n in names]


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


class GlobalStats(nn.Module):
    """
    Soft histograms + moments of the input photo, as explicit features for the head.

    Exposure, endpoints (whites/blacks) and saturation are questions about the image's
    *distribution*, which a 224x224 CNN with global average pooling only sees
    indirectly. This hands it the distribution directly: a Gaussian-kernel ("soft")
    histogram of luma (32 bins) and of each channel (16 bins), plus per-channel mean
    and std. Only elementwise ops, exp and means, so it exports to plain ONNX and runs
    fine on the onnxruntime-web WASM backend. Computed on an 8x-downsampled copy
    (28x28) - plenty for a histogram, and ~1% of the backbone's cost.
    """

    LUMA_BINS = 32
    CH_BINS = 16

    def __init__(self):
        super().__init__()
        self.register_buffer("luma_w", torch.tensor([0.2126, 0.7152, 0.0722]).view(1, 3, 1, 1),
                             persistent=False)
        self.register_buffer("c_luma", ((torch.arange(self.LUMA_BINS) + 0.5) / self.LUMA_BINS)
                             .view(1, -1, 1), persistent=False)
        self.register_buffer("c_ch", ((torch.arange(self.CH_BINS) + 0.5) / self.CH_BINS)
                             .view(1, 1, -1, 1), persistent=False)

    @property
    def dim(self) -> int:
        return self.LUMA_BINS + 3 * self.CH_BINS + 6

    @staticmethod
    def _soft_hist(x: Tensor, centres: Tensor, n_bins: int) -> Tensor:
        # x: (..., 1, N) values, centres: (..., K, 1). Kernel width ~ one bin.
        sigma = 1.0 / n_bins
        w = torch.exp(-((x - centres) ** 2) / (2.0 * sigma * sigma))
        w = w / w.sum(dim=-2, keepdim=True).clamp_min(1e-6)  # each pixel votes 1 in total
        return w.mean(dim=-1)

    def forward(self, x: Tensor) -> Tensor:
        """x: (B, 3, H, W) sRGB in [0, 1] -> (B, dim)."""
        small = nn.functional.avg_pool2d(x, 8)                      # (B,3,28,28) for 224
        b = small.shape[0]
        flat = small.reshape(b, 3, -1)                               # (B,3,N)
        luma = (small * self.luma_w).sum(1).reshape(b, 1, -1)        # (B,1,N)
        h_l = self._soft_hist(luma, self.c_luma, self.LUMA_BINS)     # (B,32)
        h_c = self._soft_hist(flat.unsqueeze(2), self.c_ch, self.CH_BINS)  # (B,3,16)
        mean = flat.mean(-1)
        std = (flat - mean.unsqueeze(-1)).pow(2).mean(-1).clamp_min(1e-8).sqrt()
        return torch.cat([h_l, h_c.reshape(b, -1), mean, std], dim=1)


class AutoEnhanceNet(nn.Module):
    """
    ``stats`` / ``maxpool`` (round 3) add the global-statistics branch and max pooling
    next to average pooling; both default off here so pre-round-3 checkpoints (r2_big)
    build and load unchanged. ``train.py`` turns them on for new runs.
    ``active`` lists the parameters the model may move; the rest are forced to 0.
    """

    def __init__(self, pretrained: bool = True, head_dim: int = 256, dropout: float = 0.2,
                 stats: bool = False, maxpool: bool = False, active: list[str] | None = None):
        super().__init__()
        weights = MobileNet_V3_Small_Weights.IMAGENET1K_V1 if pretrained else None
        backbone = mobilenet_v3_small(weights=weights)

        self.features = backbone.features
        self.pool = nn.AdaptiveAvgPool2d(1)
        self.use_max = maxpool
        self.stats = GlobalStats() if stats else None
        in_dim = 576 * (2 if maxpool else 1) + (self.stats.dim if self.stats else 0)
        self.arch = {"head_dim": head_dim, "stats": stats, "maxpool": maxpool,
                     "active": list(active) if active is not None else list(PARAM_ORDER)}
        mask = torch.tensor([1.0 if n in self.arch["active"] else 0.0 for n in PARAM_ORDER])
        self.register_buffer("active_mask", mask.view(1, -1), persistent=False)
        # Original classifier is 576->1024->1000; we use a much smaller in->head_dim->10.
        self.head = nn.Sequential(
            nn.Linear(in_dim, head_dim),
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
        """x: (B, 3, H, W) sRGB in [0, 1]. Returns (B, 10) in [-1, 1]; inactive = 0."""
        f = self.features((x - self.norm_mean) / self.norm_std)
        parts = [self.pool(f).flatten(1)]
        if self.use_max:
            parts.append(torch.amax(f, dim=(2, 3)))
        if self.stats is not None:
            parts.append(self.stats(x))
        return self.head(torch.cat(parts, dim=1)) * self.active_mask

    def backbone_parameters(self):
        return self.features.parameters()

    def head_parameters(self):
        return self.head.parameters()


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
    """
    Build a model matching the checkpoint's architecture and load it. Round-3
    checkpoints carry an ``arch`` dict; older ones (r2_big) do not, and are rebuilt as
    what they were: no stats branch, avg pooling only, all 10 outputs active.
    """
    ckpt = torch.load(path, map_location=map_location)
    state = ckpt["model"] if "model" in ckpt else ckpt
    arch = ckpt.get("arch") or {"head_dim": infer_head_dim(state), "stats": False,
                                "maxpool": False, "active": list(PARAM_ORDER)}
    model = AutoEnhanceNet(pretrained=False, **arch)
    model.load_state_dict(state)
    return model, ckpt
