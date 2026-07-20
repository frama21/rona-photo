"""Denoising trainer (NAFNet). Loss = 0.8 * L1 + 0.2 * (1 - SSIM)."""

from __future__ import annotations

from typing import Dict

import torch
import torch.nn.functional as F

from lumen_ai_engine.trainers.base import BaseTrainer, _as_float
from lumen_ai_engine.utils.metrics import psnr, ssim


class DenoiseTrainer(BaseTrainer):
    """Trainer for the NAFNet denoiser."""

    def compute_loss(
        self, prediction: torch.Tensor, target: torch.Tensor
    ) -> torch.Tensor:
        l1 = F.l1_loss(prediction, target)
        ssim_val = ssim(prediction, target)
        if not isinstance(ssim_val, torch.Tensor):
            ssim_val = torch.as_tensor(
                float(ssim_val), device=prediction.device, dtype=prediction.dtype
            )
        return 0.8 * l1 + 0.2 * (1.0 - ssim_val)

    @torch.no_grad()
    def compute_metrics(
        self, prediction: torch.Tensor, target: torch.Tensor
    ) -> Dict[str, float]:
        return {
            "psnr": _as_float(psnr(prediction, target)),
            "ssim": _as_float(ssim(prediction, target)),
        }
