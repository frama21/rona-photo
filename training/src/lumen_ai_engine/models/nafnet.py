"""NAFNet: nonlinear-activation-free network for image denoising.

Fully convolutional (dynamic H/W). Input/output are RGB NCHW float32 in
[0, 1]; the output is clamped to [0, 1]. All ops are ORT-Web friendly.
"""

from __future__ import annotations

from typing import Any, Dict

import torch
import torch.nn as nn

from lumen_ai_engine.models.layers.simple_gate import SimpleGate
from lumen_ai_engine.models.registry import ModelRegistry


class LayerNorm2d(nn.Module):
    """Channel-wise LayerNorm for NCHW tensors (normalizes over C)."""

    def __init__(self, channels: int, eps: float = 1e-6) -> None:
        super().__init__()
        self.weight = nn.Parameter(torch.ones(1, channels, 1, 1))
        self.bias = nn.Parameter(torch.zeros(1, channels, 1, 1))
        self.eps = eps

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        mean = x.mean(dim=1, keepdim=True)
        var = x.var(dim=1, keepdim=True, unbiased=False)
        x = (x - mean) / torch.sqrt(var + self.eps)
        return x * self.weight + self.bias


class SimplifiedChannelAttention(nn.Module):
    """SCA: GlobalAveragePool -> Conv1x1 -> multiply (no activation)."""

    def __init__(self, channels: int) -> None:
        super().__init__()
        self.pool = nn.AdaptiveAvgPool2d(1)
        self.conv = nn.Conv2d(channels, channels, kernel_size=1, bias=True)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return x * self.conv(self.pool(x))


class NAFBlock(nn.Module):
    """A single Nonlinear-Activation-Free block."""

    def __init__(
        self,
        channels: int,
        dw_expand: int = 2,
        ffn_expand: int = 2,
    ) -> None:
        super().__init__()
        dw_channels = channels * dw_expand
        ffn_channels = channels * ffn_expand

        # Spatial / gating branch.
        self.norm1 = LayerNorm2d(channels)
        self.conv1 = nn.Conv2d(channels, dw_channels, kernel_size=1)
        self.dwconv = nn.Conv2d(
            dw_channels,
            dw_channels,
            kernel_size=3,
            padding=1,
            groups=dw_channels,
        )
        self.gate1 = SimpleGate()
        self.sca = SimplifiedChannelAttention(dw_channels // 2)
        self.conv2 = nn.Conv2d(dw_channels // 2, channels, kernel_size=1)

        # Feed-forward branch.
        self.norm2 = LayerNorm2d(channels)
        self.conv3 = nn.Conv2d(channels, ffn_channels, kernel_size=1)
        self.gate2 = SimpleGate()
        self.conv4 = nn.Conv2d(ffn_channels // 2, channels, kernel_size=1)

        self.beta = nn.Parameter(torch.zeros(1, channels, 1, 1))
        self.gamma = nn.Parameter(torch.zeros(1, channels, 1, 1))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        y = self.norm1(x)
        y = self.conv1(y)
        y = self.dwconv(y)
        y = self.gate1(y)
        y = self.sca(y)
        y = self.conv2(y)
        x = x + y * self.beta

        y = self.norm2(x)
        y = self.conv3(y)
        y = self.gate2(y)
        y = self.conv4(y)
        x = x + y * self.gamma
        return x


@ModelRegistry.register("nafnet", task="denoise")
class NAFNet(nn.Module):
    """NAFNet denoiser: [B, 3, H, W] -> [B, 3, H, W], output in [0, 1]."""

    def __init__(
        self,
        width: int = 32,
        num_blocks: int = 4,
        dw_expand: int = 2,
        ffn_expand: int = 2,
        img_channels: int = 3,
        **kwargs: Any,
    ) -> None:
        super().__init__()
        self.intro = nn.Conv2d(img_channels, width, kernel_size=3, padding=1)
        self.blocks = nn.Sequential(
            *[NAFBlock(width, dw_expand, ffn_expand) for _ in range(num_blocks)]
        )
        self.ending = nn.Conv2d(width, img_channels, kernel_size=3, padding=1)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        feat = self.intro(x)
        feat = self.blocks(feat)
        residual = self.ending(feat)
        out = x + residual
        return torch.clamp(out, 0.0, 1.0)


def build_nafnet(**cfg: Any) -> NAFNet:
    """Build a :class:`NAFNet` from a config dict (ignores unknown keys)."""
    allowed = {"width", "num_blocks", "dw_expand", "ffn_expand", "img_channels"}
    params: Dict[str, Any] = {k: v for k, v in cfg.items() if k in allowed}
    return NAFNet(**params)
