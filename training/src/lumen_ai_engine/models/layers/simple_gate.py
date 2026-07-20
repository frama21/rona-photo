"""SimpleGate: the gated activation used by NAFNet."""

from __future__ import annotations

import torch
import torch.nn as nn


class SimpleGate(nn.Module):
    """Split the channel dim in two and multiply the halves elementwise.

    Input ``[B, 2C, H, W]`` -> output ``[B, C, H, W]``. This is an
    ORT-Web-friendly replacement for a nonlinearity (Split + Mul only).
    """

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        a, b = x.chunk(2, dim=1)
        return a * b
