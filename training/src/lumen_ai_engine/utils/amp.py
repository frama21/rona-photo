"""Automatic mixed precision helpers."""

from __future__ import annotations

from contextlib import contextmanager
from typing import Iterator

import torch


def autocast_ctx(enabled: bool = True, device_type: str = "cuda"):
    """Return a torch.autocast context manager (no-op if disabled/CPU)."""
    if not enabled or not torch.cuda.is_available():
        return _null_ctx()
    return torch.autocast(device_type=device_type, enabled=True)


@contextmanager
def _null_ctx() -> Iterator[None]:
    yield None


def make_grad_scaler(enabled: bool = True) -> torch.cuda.amp.GradScaler:
    """Create a GradScaler; disabled scalers pass gradients through unchanged."""
    return torch.cuda.amp.GradScaler(enabled=enabled and torch.cuda.is_available())


class AMPTrainer:
    """Thin wrapper bundling an autocast context and a grad scaler."""

    def __init__(self, enabled: bool = True, device_type: str = "cuda") -> None:
        self.enabled = enabled and torch.cuda.is_available()
        self.device_type = device_type
        self.scaler = make_grad_scaler(self.enabled)

    def autocast(self):
        return autocast_ctx(self.enabled, self.device_type)

    def step(self, loss: torch.Tensor, optimizer: torch.optim.Optimizer) -> None:
        """Backward + optimizer step with scaling; zeros grads afterwards."""
        self.scaler.scale(loss).backward()
        self.scaler.step(optimizer)
        self.scaler.update()
        optimizer.zero_grad(set_to_none=True)
