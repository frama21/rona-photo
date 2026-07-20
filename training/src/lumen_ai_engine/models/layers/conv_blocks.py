"""Convolutional building blocks: ConvBNReLU and the RSU blocks for U2Net.

RSU (ReSidual U-block) is the core module of U2Net. Each RSU is itself a
small U-Net with an inner residual connection. All ops (Conv, BN, ReLU,
MaxPool, bilinear Upsample/Resize, Concat, Add) are ORT-Web friendly.
"""

from __future__ import annotations

import torch
import torch.nn as nn
import torch.nn.functional as F


class ConvBNReLU(nn.Module):
    """Conv2d -> BatchNorm2d -> ReLU with dilation support."""

    def __init__(
        self,
        in_channels: int,
        out_channels: int,
        dilation: int = 1,
    ) -> None:
        super().__init__()
        self.conv = nn.Conv2d(
            in_channels,
            out_channels,
            kernel_size=3,
            padding=dilation,
            dilation=dilation,
        )
        self.bn = nn.BatchNorm2d(out_channels)
        self.relu = nn.ReLU(inplace=True)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.relu(self.bn(self.conv(x)))


def _upsample_like(x: torch.Tensor, ref: torch.Tensor) -> torch.Tensor:
    """Bilinearly resize ``x`` to the spatial size of ``ref``."""
    return F.interpolate(
        x, size=ref.shape[2:], mode="bilinear", align_corners=False
    )


class _RSUBase(nn.Module):
    """Shared machinery for the depth-configurable RSU blocks (RSU7..RSU4)."""

    def __init__(
        self,
        depth: int,
        in_channels: int,
        mid_channels: int,
        out_channels: int,
    ) -> None:
        super().__init__()
        self.depth = depth

        self.conv_in = ConvBNReLU(in_channels, out_channels, dilation=1)

        # Encoder path: (depth - 1) downsampling stages.
        self.enc = nn.ModuleList()
        self.pools = nn.ModuleList()
        self.enc.append(ConvBNReLU(out_channels, mid_channels, dilation=1))
        for _ in range(depth - 2):
            self.pools.append(nn.MaxPool2d(2, stride=2, ceil_mode=True))
            self.enc.append(ConvBNReLU(mid_channels, mid_channels, dilation=1))

        # Bottleneck with dilation=2 (no resolution change).
        self.bottleneck = ConvBNReLU(mid_channels, mid_channels, dilation=2)

        # Decoder path: (depth - 1) stages, each fusing the skip connection.
        self.dec = nn.ModuleList()
        for _ in range(depth - 2):
            self.dec.append(ConvBNReLU(mid_channels * 2, mid_channels, dilation=1))
        self.dec.append(ConvBNReLU(mid_channels * 2, out_channels, dilation=1))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        x_in = self.conv_in(x)

        skips = []
        h = self.enc[0](x_in)
        skips.append(h)
        for i in range(self.depth - 2):
            h = self.pools[i](h)
            h = self.enc[i + 1](h)
            skips.append(h)

        h = self.bottleneck(h)

        # Decode: first fusion uses the deepest encoder feature (no upsample).
        h = self.dec[0](torch.cat((h, skips[-1]), dim=1))
        for i in range(1, self.depth - 1):
            h = _upsample_like(h, skips[-1 - i])
            h = self.dec[i](torch.cat((h, skips[-1 - i]), dim=1))

        return h + x_in


class RSU7(_RSUBase):
    """RSU-7 (7 layers deep)."""

    def __init__(self, in_channels: int, mid_channels: int, out_channels: int) -> None:
        super().__init__(7, in_channels, mid_channels, out_channels)


class RSU6(_RSUBase):
    """RSU-6."""

    def __init__(self, in_channels: int, mid_channels: int, out_channels: int) -> None:
        super().__init__(6, in_channels, mid_channels, out_channels)


class RSU5(_RSUBase):
    """RSU-5."""

    def __init__(self, in_channels: int, mid_channels: int, out_channels: int) -> None:
        super().__init__(5, in_channels, mid_channels, out_channels)


class RSU4(_RSUBase):
    """RSU-4."""

    def __init__(self, in_channels: int, mid_channels: int, out_channels: int) -> None:
        super().__init__(4, in_channels, mid_channels, out_channels)


class RSU4F(nn.Module):
    """RSU-4F: a dilation-only variant (no down/up-sampling).

    Used at the deepest encoder/decoder levels where the feature map is
    already small; dilations replace pooling to preserve resolution.
    """

    def __init__(self, in_channels: int, mid_channels: int, out_channels: int) -> None:
        super().__init__()
        self.conv_in = ConvBNReLU(in_channels, out_channels, dilation=1)

        self.enc1 = ConvBNReLU(out_channels, mid_channels, dilation=1)
        self.enc2 = ConvBNReLU(mid_channels, mid_channels, dilation=2)
        self.enc3 = ConvBNReLU(mid_channels, mid_channels, dilation=4)

        self.bottleneck = ConvBNReLU(mid_channels, mid_channels, dilation=8)

        self.dec3 = ConvBNReLU(mid_channels * 2, mid_channels, dilation=4)
        self.dec2 = ConvBNReLU(mid_channels * 2, mid_channels, dilation=2)
        self.dec1 = ConvBNReLU(mid_channels * 2, out_channels, dilation=1)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        x_in = self.conv_in(x)

        h1 = self.enc1(x_in)
        h2 = self.enc2(h1)
        h3 = self.enc3(h2)

        b = self.bottleneck(h3)

        d3 = self.dec3(torch.cat((b, h3), dim=1))
        d2 = self.dec2(torch.cat((d3, h2), dim=1))
        d1 = self.dec1(torch.cat((d2, h1), dim=1))

        return d1 + x_in
