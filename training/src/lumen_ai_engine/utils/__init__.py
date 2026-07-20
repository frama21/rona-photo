"""Utility subpackage: errors, image IO, metrics/losses, seeding, logging,
checkpointing, error handling and AMP helpers."""

from __future__ import annotations

from lumen_ai_engine.utils.errors import (
    ConfigError,
    DatasetNotFoundError,
    ExportError,
    LumenError,
    ModelNotFoundError,
)
from lumen_ai_engine.utils.image import (
    load_image,
    save_image,
    tensor_to_uint8,
    to_chw01,
)
from lumen_ai_engine.utils.logging import get_logger
from lumen_ai_engine.utils.metrics import (
    VGG19PerceptualLoss,
    bce_dice,
    calculate_lpips,
    charbonnier,
    dice_coefficient,
    iou,
    l1,
    pixel_accuracy,
    psnr,
    ssim,
    ssim_l1,
)
from lumen_ai_engine.utils.seed import seed_everything

__all__ = [
    # errors
    "LumenError",
    "ModelNotFoundError",
    "DatasetNotFoundError",
    "ExportError",
    "ConfigError",
    # image
    "load_image",
    "to_chw01",
    "save_image",
    "tensor_to_uint8",
    # metrics / losses
    "psnr",
    "ssim",
    "iou",
    "dice_coefficient",
    "pixel_accuracy",
    "l1",
    "charbonnier",
    "bce_dice",
    "ssim_l1",
    "VGG19PerceptualLoss",
    "calculate_lpips",
    # misc
    "seed_everything",
    "get_logger",
]
