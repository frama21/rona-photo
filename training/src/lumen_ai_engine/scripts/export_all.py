"""Export ALL six deploy models to the frontend's fixed basenames.

Resolves, per deploy slot, ``config -> checkpoint -> deploy_name`` and writes
``<out-dir>/<deploy_name>.onnx`` (default out-dir ``../public/models``). If a
slot has no checkpoint the (untrained) model is still exported so the six files
always exist -- useful for smoke / plumbing checks.

Usage::

    python -m lumen_ai_engine.scripts.export_all --run-dir runs --out-dir ../public/models
"""

from __future__ import annotations

import argparse
from pathlib import Path
from typing import Any, Dict, List, NamedTuple, Optional

from lumen_ai_engine.engine.config_manager import ConfigManager
from lumen_ai_engine.exporters.pipeline import export_model_for_slot
from lumen_ai_engine.models import ModelRegistry
from lumen_ai_engine.scripts.export import build_model, load_weights
from lumen_ai_engine.utils.logging import get_logger

logger = get_logger("lumen.export_all")

_TASK_ALIASES = {"denoise": "denoise", "sr": "sr", "segment": "segment"}

# Checkpoint filenames searched inside each slot's run subdirectory, in order.
_CKPT_NAMES = ("checkpoint_best.pth", "best.pt", "checkpoint_last.pth")


class Slot(NamedTuple):
    """One deploy slot: which config produces which fixed ONNX basename."""

    config: str          # relative to the configs directory
    deploy_name: str     # the fixed frontend basename


# The six shipped deploy files. Each maps to one chosen config/tier.
DEFAULT_SLOTS: List[Slot] = [
    Slot("denoise/mid.yaml", "denoise"),
    Slot("sr/x2_mid.yaml", "superres-x2"),
    Slot("sr/x4_mid.yaml", "superres-x4"),
    Slot("segmentation/subject.yaml", "segment-subject"),
    Slot("segmentation/background.yaml", "segment-background"),
    Slot("segmentation/sky.yaml", "segment-sky"),
]


def parse_args(argv: Optional[List[str]] = None) -> argparse.Namespace:
    """Parse command-line arguments."""
    parser = argparse.ArgumentParser(description="Export all six deploy ONNX models.")
    parser.add_argument("--run-dir", default="runs", help="Root dir holding per-slot checkpoints.")
    parser.add_argument("--configs-dir", default="configs", help="Root dir of the YAML configs.")
    parser.add_argument("--out-dir", default="../public/models", help="Output dir for the .onnx.")
    parser.add_argument("--quantize", action="store_true", help="Also INT8-quantize (wasm only).")
    return parser.parse_args(argv)


def _find_checkpoint(run_dir: Path, deploy_name: str) -> Optional[Path]:
    """Locate a checkpoint for ``deploy_name`` under ``run_dir/<deploy_name>/``."""
    slot_dir = run_dir / deploy_name
    for name in _CKPT_NAMES:
        candidate = slot_dir / name
        if candidate.is_file():
            return candidate
    return None


def export_slot(slot: Slot, args: argparse.Namespace) -> Path:
    """Build, weight-load and export a single deploy slot."""
    config_path = Path(args.configs_dir) / slot.config
    config: Dict[str, Any] = ConfigManager(str(config_path)).to_container()

    model, name = build_model(config)
    checkpoint = _find_checkpoint(Path(args.run_dir), slot.deploy_name)
    load_weights(model, str(checkpoint) if checkpoint else None)
    model.eval()

    task = ModelRegistry.get_metadata(name).get("task") or config.get("task")
    task = _TASK_ALIASES.get(str(task), str(task))
    scale = (config.get("model") or {}).get("scale")
    export_cfg = config.get("export") or {}

    in_channels = int((config.get("model") or {}).get("img_channels", 3))
    return export_model_for_slot(
        model=model,
        deploy_name=slot.deploy_name,
        task=task,
        scale=scale,
        out_dir=args.out_dir,
        quantize=args.quantize or bool(export_cfg.get("quantize", False)),
        opset_version=int(export_cfg.get("opset", 17)),
        in_channels=in_channels,
    )


def main(argv: Optional[List[str]] = None) -> List[Path]:
    """Entry point: export every deploy slot; continue past per-slot failures."""
    args = parse_args(argv)
    exported: List[Path] = []
    failures: List[str] = []
    for slot in DEFAULT_SLOTS:
        try:
            path = export_slot(slot, args)
            exported.append(path)
            logger.info("[ok] %s -> %s", slot.deploy_name, path)
        except Exception as exc:  # keep exporting the remaining slots
            failures.append(f"{slot.deploy_name}: {exc}")
            logger.error("[fail] %s: %s", slot.deploy_name, exc)

    logger.info("Exported %d/%d deploy models to %s", len(exported), len(DEFAULT_SLOTS), args.out_dir)
    if failures:
        logger.error("Failures:\n%s", "\n".join(failures))
    return exported


if __name__ == "__main__":  # pragma: no cover
    main()
