"""Segmentation trainer (U2Net). Loss = BCE-Dice on sigmoid outputs."""

from __future__ import annotations

from typing import Dict

import torch

from lumen_ai_engine.trainers.base import BaseTrainer, _as_float
from lumen_ai_engine.utils.metrics import bce_dice, iou, pixel_accuracy


class SegmentationTrainer(BaseTrainer):
    """Trainer for the U2Net binary segmentation models."""

    def compute_loss(
        self, prediction: torch.Tensor, target: torch.Tensor
    ) -> torch.Tensor:
        loss = bce_dice(prediction, target)
        if not isinstance(loss, torch.Tensor):
            loss = torch.as_tensor(
                float(loss), device=prediction.device, dtype=prediction.dtype
            )
        return loss

    @torch.no_grad()
    def compute_metrics(
        self, prediction: torch.Tensor, target: torch.Tensor
    ) -> Dict[str, float]:
        return {
            "iou": _as_float(iou(prediction, target)),
            "pixel_accuracy": _as_float(pixel_accuracy(prediction, target)),
        }
