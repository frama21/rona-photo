"""Evaluate a trained checkpoint on its validation set and print metrics.

Usage::

    python -m lumen_ai_engine.scripts.evaluate \
        --config configs/segmentation/subject.yaml \
        --checkpoint runs/segment-subject/checkpoint_best.pth
"""

from __future__ import annotations

import argparse
from pathlib import Path
from typing import Any, Dict, List, Optional

import torch

from lumen_ai_engine.engine.config_manager import ConfigManager
from lumen_ai_engine.engine.data_pipeline import DataPipeline
from lumen_ai_engine.models import ModelRegistry
from lumen_ai_engine.scripts.export import build_model
from lumen_ai_engine.trainers import DenoiseTrainer, SegmentationTrainer, SRTrainer
from lumen_ai_engine.utils.logging import get_logger

logger = get_logger("lumen.evaluate")

_TRAINER_BY_TASK = {
    "denoise": DenoiseTrainer,
    "sr": SRTrainer,
    "segment": SegmentationTrainer,
}


def parse_args(argv: Optional[List[str]] = None) -> argparse.Namespace:
    """Parse command-line arguments."""
    parser = argparse.ArgumentParser(description="Evaluate a checkpoint on the val set.")
    parser.add_argument("--config", "-c", required=True, help="Leaf YAML config.")
    parser.add_argument("--checkpoint", required=True, help="Checkpoint path to evaluate.")
    parser.add_argument("--gpu", type=int, default=None, help="CUDA device index (else CPU).")
    return parser.parse_args(argv)


def _resolve_device(gpu: Optional[int]) -> torch.device:
    """Pick the evaluation device."""
    if gpu is not None and torch.cuda.is_available():
        return torch.device(f"cuda:{gpu}")
    return torch.device("cuda" if torch.cuda.is_available() and gpu is None else "cpu")


def main(argv: Optional[List[str]] = None) -> Dict[str, float]:
    """Entry point: build model + val loader, load weights, run validate()."""
    args = parse_args(argv)
    config = ConfigManager(args.config).to_container()

    model, name = build_model(config)
    task = ModelRegistry.get_metadata(name).get("task") or config.get("task")
    trainer_cls = _TRAINER_BY_TASK.get(str(task))
    if trainer_cls is None:
        raise ValueError(f"No trainer for task '{task}' (model '{name}').")

    device = _resolve_device(args.gpu)
    _, val_loader = DataPipeline(config).build_dataloaders()

    # A dummy optimizer satisfies BaseTrainer's constructor; only validate() runs.
    optimizer = torch.optim.AdamW(model.parameters(), lr=1e-3)
    trainer = trainer_cls(
        model=model,
        optimizer=optimizer,
        scheduler=None,
        train_loader=val_loader,
        val_loader=val_loader,
        device=device,
        config=config,
        logger=logger,
    )
    trainer.load_checkpoint(Path(args.checkpoint))

    metrics = trainer.validate()
    logger.info("Evaluation metrics for '%s':", name)
    for key, value in metrics.items():
        logger.info("  %-16s %.4f", key, value)
        print(f"{key}: {value:.6f}")
    return metrics


if __name__ == "__main__":  # pragma: no cover
    main()
