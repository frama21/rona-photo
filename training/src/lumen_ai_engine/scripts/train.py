"""Train a single model from a Hydra-style config.

Usage::

    python -m lumen_ai_engine.scripts.train --config configs/denoise/mid.yaml
    lumen-train -c configs/sr/x2_low.yaml --gpu 0 --override training.num_epochs=200

The script only wires argparse -> seed -> ConfigManager -> TrainingEngine.run().
The epoch/validation/checkpoint loop lives in ``BaseTrainer.fit`` (owned by the
trainers subtree); ``TrainingEngine`` is a thin wiring layer over it.
"""

from __future__ import annotations

import argparse
from typing import Any, Dict, List, Optional

from lumen_ai_engine.engine.config_manager import ConfigManager
from lumen_ai_engine.engine.training_engine import TrainingEngine
from lumen_ai_engine.trackers.base import ExperimentTracker, NoOpTracker
from lumen_ai_engine.utils.errors import ConfigError
from lumen_ai_engine.utils.logging import get_logger
from lumen_ai_engine.utils.seed import seed_everything

logger = get_logger("lumen.train")


def parse_args(argv: Optional[List[str]] = None) -> argparse.Namespace:
    """Parse command-line arguments."""
    parser = argparse.ArgumentParser(description="Train a lumen_ai_engine model.")
    parser.add_argument("--config", "-c", required=True, help="Path to the leaf YAML config.")
    parser.add_argument("--gpu", type=int, default=None, help="CUDA device index (else CPU/auto).")
    parser.add_argument("--resume", default=None, help="Checkpoint path to resume from.")
    parser.add_argument("--output-dir", default=None, help="Override the run output directory.")
    parser.add_argument(
        "--override",
        nargs="*",
        default=[],
        metavar="KEY=VALUE",
        help="OmegaConf dotlist overrides, e.g. training.batch_size=64.",
    )
    parser.add_argument("--seed", type=int, default=1337, help="Global RNG seed.")
    return parser.parse_args(argv)


def _build_overrides(args: argparse.Namespace) -> List[str]:
    """Fold CLI flags into an OmegaConf dotlist override list."""
    overrides: List[str] = list(args.override)
    if args.gpu is not None:
        overrides.append(f"hardware.device=cuda:{args.gpu}")
    if args.output_dir is not None:
        overrides.append(f"training.output_dir={args.output_dir}")
    if args.resume is not None:
        overrides.append(f"training.resume={args.resume}")
    return overrides


def _build_tracker(config: Dict[str, Any]) -> ExperimentTracker:
    """Instantiate the experiment tracker requested by the config (default: no-op)."""
    tracking = config.get("tracking") or {}
    backend = str(tracking.get("backend", "none")).lower()
    if backend in {"wandb", "wb"}:
        from lumen_ai_engine.trackers.wandb_tracker import WandbTracker

        return WandbTracker()
    if backend in {"mlflow", "ml"}:
        from lumen_ai_engine.trackers.mlflow_tracker import MLflowTracker

        return MLflowTracker()
    return NoOpTracker(logger)


def main(argv: Optional[List[str]] = None) -> Dict[str, Any]:
    """Entry point: resolve config, seed, and run training."""
    args = parse_args(argv)
    seed_everything(args.seed)

    manager = ConfigManager(args.config, overrides=_build_overrides(args))
    if not manager.validate():
        raise ConfigError(f"Config '{args.config}' is missing required sections.")
    config = manager.to_container()

    logger.info("Training with config '%s'", args.config)
    tracker = _build_tracker(config)
    engine = TrainingEngine(config, tracker=tracker)
    results = engine.run()
    logger.info("Training finished: %s", results)
    return results


if __name__ == "__main__":  # pragma: no cover
    main()
