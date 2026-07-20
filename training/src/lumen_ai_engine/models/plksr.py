"""PLKSR: partial large-kernel super-resolution network.

Per-scale model ([B, 3, H, W] -> [B, 3, sH, sW]) using PixelShuffle
upsampling. Fully convolutional (dynamic H/W). Output in [0, 1].
"""

from __future__ import annotations

from typing import Any, Dict

import torch
import torch.nn as nn

from lumen_ai_engine.models.layers.pixel_attention import PixelAttention
from lumen_ai_engine.models.registry import ModelRegistry


class PLKBlock(nn.Module):
    """Conv3x3 -> PixelAttention -> Conv3x3 with a residual connection."""

    def __init__(self, channels: int) -> None:
        super().__init__()
        self.conv1 = nn.Conv2d(channels, channels, kernel_size=3, padding=1)
        self.attn = PixelAttention(channels)
        self.conv2 = nn.Conv2d(channels, channels, kernel_size=3, padding=1)
        self.act = nn.GELU()

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        y = self.act(self.conv1(x))
        y = self.attn(y)
        y = self.conv2(y)
        return x + y


class _UpsampleBlock(nn.Module):
    """Conv3x3(C -> C*4) followed by PixelShuffle(2): 2x upscaling."""

    def __init__(self, channels: int) -> None:
        super().__init__()
        self.conv = nn.Conv2d(channels, channels * 4, kernel_size=3, padding=1)
        self.shuffle = nn.PixelShuffle(2)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.shuffle(self.conv(x))


@ModelRegistry.register("plksr", task="sr")
class PLKSR(nn.Module):
    """PLKSR super-resolver for a fixed integer ``scale`` (2 or 4)."""

    def __init__(
        self,
        scale: int = 2,
        width: int = 32,
        num_blocks: int = 8,
        img_channels: int = 3,
        **kwargs: Any,
    ) -> None:
        super().__init__()
        if scale not in (2, 4):
            raise ValueError(f"PLKSR supports scale 2 or 4, got {scale}")
        self.scale = scale

        self.head = nn.Conv2d(img_channels, width, kernel_size=3, padding=1)
        self.body = nn.Sequential(
            *[PLKBlock(width) for _ in range(num_blocks)]
        )
        self.body_tail = nn.Conv2d(width, width, kernel_size=3, padding=1)

        num_stages = 1 if scale == 2 else 2
        self.upsampler = nn.Sequential(
            *[_UpsampleBlock(width) for _ in range(num_stages)]
        )
        self.tail = nn.Conv2d(width, img_channels, kernel_size=3, padding=1)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        feat = self.head(x)
        body = self.body_tail(self.body(feat))
        feat = feat + body
        feat = self.upsampler(feat)
        out = self.tail(feat)
        return torch.clamp(out, 0.0, 1.0)


def build_plksr(**cfg: Any) -> PLKSR:
    """Build a :class:`PLKSR` from a config dict (ignores unknown keys)."""
    allowed = {"scale", "width", "num_blocks", "img_channels"}
    params: Dict[str, Any] = {k: v for k, v in cfg.items() if k in allowed}
    return PLKSR(**params)
