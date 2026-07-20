"""Trainers subpackage: Template Method base + per-task concrete trainers."""

from __future__ import annotations

from lumen_ai_engine.trainers.base import BaseTrainer
from lumen_ai_engine.trainers.denoise import DenoiseTrainer
from lumen_ai_engine.trainers.segmentation import SegmentationTrainer
from lumen_ai_engine.trainers.super_resolution import SRTrainer

__all__ = [
    "BaseTrainer",
    "DenoiseTrainer",
    "SRTrainer",
    "SegmentationTrainer",
]
