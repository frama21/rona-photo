"""Export ONE trained checkpoint to its fixed deploy ONNX file.

Usage::

    python -m lumen_ai_engine.scripts.export \
        --config configs/denoise/mid.yaml \
        --checkpoint runs/denoise/checkpoint_best.pth \
        --out-dir ../public/models

The deploy basename is read from ``export.deploy_name`` in the config unless
``--deploy-name`` is given. Dummy inputs / dynamic axes are chosen by task
inside :func:`export_model_for_slot`.
"""

from __future__ import annotations

import argparse
from pathlib import Path
from typing import Any, Dict, List, Optional

import torch

from lumen_ai_engine.engine.config_manager import ConfigManager
from lumen_ai_engine.exporters.pipeline import export_model_for_slot
from lumen_ai_engine.models import ModelRegistry
from lumen_ai_engine.utils.errors import ExportError, ModelNotFoundError
from lumen_ai_engine.utils.logging import get_logger

logger = get_logger("lumen.export")

# Registry task id -> export slot task expected by export_model_for_slot.
_TASK_ALIASES = {"denoise": "denoise", "sr": "sr", "segment": "segment"}


def parse_args(argv: Optional[List[str]] = None) -> argparse.Namespace:
    """Parse command-line arguments."""
    parser = argparse.ArgumentParser(description="Export one checkpoint to deploy ONNX.")
    parser.add_argument("--config", "-c", required=True, help="Leaf YAML config for the model.")
    parser.add_argument("--checkpoint", default=None, help="Checkpoint path (weights).")
    parser.add_argument("--deploy-name", default=None, help="Fixed deploy basename override.")
    parser.add_argument("--out-dir", default=None, help="Output directory for the .onnx.")
    parser.add_argument("--quantize", action="store_true", help="Also INT8-quantize (wasm only).")
    return parser.parse_args(argv)


def build_model(config: Dict[str, Any]) -> Any:
    """Instantiate the model described by ``config['model']`` via the registry."""
    model_cfg = dict(config.get("model") or {})
    name = model_cfg.pop("name", None) or model_cfg.pop("arch", None)
    if not name:
        raise ModelNotFoundError("config.model needs a 'name' (or 'arch') key.")
    # Strip descriptive-only keys that are not constructor arguments.
    for key in ("arch", "tier", "task"):
        model_cfg.pop(key, None)
    return ModelRegistry.create(name, **model_cfg), name


def load_weights(model: torch.nn.Module, checkpoint: Optional[str]) -> None:
    """Load a checkpoint state dict into ``model`` (no-op if none given)."""
    if not checkpoint:
        logger.warning("No checkpoint given; exporting randomly-initialised weights.")
        return
    state = torch.load(Path(checkpoint), map_location="cpu")
    state_dict = state.get("model_state_dict", state) if isinstance(state, dict) else state
    model.load_state_dict(state_dict)
    logger.info("Loaded weights from %s", checkpoint)


def main(argv: Optional[List[str]] = None) -> Path:
    """Entry point: build model, load weights, export the deploy slot."""
    args = parse_args(argv)
    config = ConfigManager(args.config).to_container()

    model, name = build_model(config)
    load_weights(model, args.checkpoint)
    model.eval()

    export_cfg = config.get("export") or {}
    deploy_name = args.deploy_name or export_cfg.get("deploy_name")
    if not deploy_name:
        raise ExportError("No deploy name: pass --deploy-name or set export.deploy_name.")

    task = ModelRegistry.get_metadata(name).get("task") or config.get("task")
    task = _TASK_ALIASES.get(str(task), str(task))
    scale = (config.get("model") or {}).get("scale")
    out_dir = args.out_dir or export_cfg.get("out_dir", "../public/models")
    opset = int(export_cfg.get("opset", 17))

    path = export_model_for_slot(
        model=model,
        deploy_name=deploy_name,
        task=task,
        scale=scale,
        out_dir=out_dir,
        quantize=args.quantize or bool(export_cfg.get("quantize", False)),
        opset_version=opset,
    )
    logger.info("Exported %s -> %s", deploy_name, path)
    return path


if __name__ == "__main__":  # pragma: no cover
    main()
