"""Super-resolution trainer (PLKSR).

Loss = L1 (+ 0.1 * VGG19 perceptual when ``use_perceptual`` is enabled).
"""

from __future__ import annotations

import logging
from typing import Any, Dict, Mapping, Optional

import torch
import torch.nn.functional as F
from torch import nn
from torch.utils.data import DataLoader

from lumen_ai_engine.trainers.base import BaseTrainer, _as_float
from lumen_ai_engine.utils.metrics import VGG19PerceptualLoss, psnr, ssim


class SRTrainer(BaseTrainer):
    """Trainer for the PLKSR super-resolution models."""

    def __init__(
        self,
        model: nn.Module,
        optimizer: torch.optim.Optimizer,
        scheduler: Optional[torch.optim.lr_scheduler._LRScheduler],
        train_loader: DataLoader,
        val_loader: DataLoader,
        device: torch.device,
        config: Mapping[str, Any],
        logger: Optional[logging.Logger] = None,
        use_perceptual: bool = False,
        use_gan: bool = False,
    ) -> None:
        super().__init__(
            model, optimizer, scheduler, train_loader, val_loader, device, config, logger
        )
        self.use_perceptual = use_perceptual
        self.use_gan = use_gan  # reserved; GAN training not implemented for deploy
        self._perceptual: Optional[VGG19PerceptualLoss] = None
        if self.use_perceptual:
            self._perceptual = VGG19PerceptualLoss().to(device)

    def compute_loss(
        self, prediction: torch.Tensor, target: torch.Tensor
    ) -> torch.Tensor:
        loss = F.l1_loss(prediction, target)
        if self.use_perceptual and self._perceptual is not None:
            perceptual = self._perceptual(prediction, target)
            if not isinstance(perceptual, torch.Tensor):
                perceptual = torch.as_tensor(
                    float(perceptual), device=prediction.device, dtype=prediction.dtype
                )
            loss = loss + 0.1 * perceptual
        return loss

    @torch.no_grad()
    def compute_metrics(
        self, prediction: torch.Tensor, target: torch.Tensor
    ) -> Dict[str, float]:
        return {
            "psnr": _as_float(psnr(prediction, target)),
            "ssim": _as_float(ssim(prediction, target)),
        }
