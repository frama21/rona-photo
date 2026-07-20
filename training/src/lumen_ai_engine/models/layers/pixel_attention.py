"""Pixel/channel attention block used by PLKSR."""

from __future__ import annotations

import torch
import torch.nn as nn


class PixelAttention(nn.Module):
    """Squeeze-and-excitation style channel attention on a feature map.

    GlobalAveragePool -> Conv1x1 -> Sigmoid -> multiply with the input.
    All ops are ORT-Web friendly (GlobalAveragePool, Conv, Sigmoid, Mul).
    """

    def __init__(self, channels: int) -> None:
        super().__init__()
        self.pool = nn.AdaptiveAvgPool2d(1)
        self.conv = nn.Conv2d(channels, channels, kernel_size=1, bias=True)
        self.sigmoid = nn.Sigmoid()

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        attn = self.sigmoid(self.conv(self.pool(x)))
        return x * attn
