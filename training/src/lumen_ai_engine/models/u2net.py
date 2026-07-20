"""U2Net: nested U-structure for binary segmentation / masking.

Deployed as three separate single-channel (sigmoid) models. Fixed
256x256 input -> [B, 1, 256, 256] per-pixel foreground probability.
"""

from __future__ import annotations

from typing import Any, Dict, List

import torch
import torch.nn as nn
import torch.nn.functional as F

from lumen_ai_engine.models.layers.conv_blocks import (
    RSU4,
    RSU4F,
    RSU5,
    RSU6,
    RSU7,
    _upsample_like,
)
from lumen_ai_engine.models.registry import ModelRegistry


@ModelRegistry.register("u2net", task="segment")
class U2Net(nn.Module):
    """U2Net (U2NetP-style, channel-scaled by ``base_channels``).

    Args:
        num_classes: Output channels (always 1 for LUMEN's binary masks).
        base_channels: Inner (mid) width of the RSU blocks; the stage
            output width is ``base_channels * 4``.
        img_channels: Number of input channels (3 for RGB).
    """

    def __init__(
        self,
        num_classes: int = 1,
        base_channels: int = 16,
        img_channels: int = 3,
        **kwargs: Any,
    ) -> None:
        super().__init__()
        mid = base_channels
        out = base_channels * 4

        self.pool = nn.MaxPool2d(2, stride=2, ceil_mode=True)

        # Encoder.
        self.en1 = RSU7(img_channels, mid, out)
        self.en2 = RSU6(out, mid, out)
        self.en3 = RSU5(out, mid, out)
        self.en4 = RSU4(out, mid, out)
        self.en5 = RSU4F(out, mid, out)
        self.en6 = RSU4F(out, mid, out)

        # Decoder (input channels are 2*out due to skip concat).
        self.de5 = RSU4F(out * 2, mid, out)
        self.de4 = RSU4(out * 2, mid, out)
        self.de3 = RSU5(out * 2, mid, out)
        self.de2 = RSU6(out * 2, mid, out)
        self.de1 = RSU7(out * 2, mid, out)

        # Side output heads (one per decoder stage + the bottleneck).
        self.side1 = nn.Conv2d(out, num_classes, kernel_size=3, padding=1)
        self.side2 = nn.Conv2d(out, num_classes, kernel_size=3, padding=1)
        self.side3 = nn.Conv2d(out, num_classes, kernel_size=3, padding=1)
        self.side4 = nn.Conv2d(out, num_classes, kernel_size=3, padding=1)
        self.side5 = nn.Conv2d(out, num_classes, kernel_size=3, padding=1)
        self.side6 = nn.Conv2d(out, num_classes, kernel_size=3, padding=1)

        self.fuse = nn.Conv2d(num_classes * 6, num_classes, kernel_size=1)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        # Encoder.
        h1 = self.en1(x)
        h2 = self.en2(self.pool(h1))
        h3 = self.en3(self.pool(h2))
        h4 = self.en4(self.pool(h3))
        h5 = self.en5(self.pool(h4))
        h6 = self.en6(self.pool(h5))

        # Decoder with skip concatenations.
        d5 = self.de5(torch.cat((_upsample_like(h6, h5), h5), dim=1))
        d4 = self.de4(torch.cat((_upsample_like(d5, h4), h4), dim=1))
        d3 = self.de3(torch.cat((_upsample_like(d4, h3), h3), dim=1))
        d2 = self.de2(torch.cat((_upsample_like(d3, h2), h2), dim=1))
        d1 = self.de1(torch.cat((_upsample_like(d2, h1), h1), dim=1))

        # Side outputs, upsampled to the input resolution and fused.
        s1 = self.side1(d1)
        s2 = _upsample_like(self.side2(d2), s1)
        s3 = _upsample_like(self.side3(d3), s1)
        s4 = _upsample_like(self.side4(d4), s1)
        s5 = _upsample_like(self.side5(d5), s1)
        s6 = _upsample_like(self.side6(h6), s1)

        fused: List[torch.Tensor] = [s1, s2, s3, s4, s5, s6]
        out = self.fuse(torch.cat(fused, dim=1))
        return torch.sigmoid(out)


def build_u2net(**cfg: Any) -> U2Net:
    """Build a :class:`U2Net` from a config dict (ignores unknown keys)."""
    allowed = {"num_classes", "base_channels", "img_channels"}
    params: Dict[str, Any] = {k: v for k, v in cfg.items() if k in allowed}
    return U2Net(**params)
