"""Export pipeline: ordered, self-skipping steps producing deploy ONNX files.

The pipeline drives an :class:`ONNXExporter` through raw export, simplification,
strict fp32 validation, optional INT8 quantization (wasm/CPU only), quantized
re-validation, and metadata generation. The SHIPPED artifact is always promoted
to the bare deploy basename ``<name>.onnx`` under the output directory.
"""

from __future__ import annotations

import shutil
from abc import ABC, abstractmethod
from pathlib import Path
from typing import Any, Dict, List, Optional, Union

import torch
import torch.nn as nn

from lumen_ai_engine.exporters.onnx_exporter import ONNXExporter
from lumen_ai_engine.utils.errors import ExportError
from lumen_ai_engine.utils.logging import get_logger

logger = get_logger(__name__)


# Dynamic axes for image-op models (dynamic batch + H/W); channels fixed at 3.
_IMAGE_DYNAMIC_AXES: Dict[str, Dict[int, str]] = {
    "input": {0: "batch", 2: "height", 3: "width"},
    "output": {0: "batch", 2: "height", 3: "width"},
}


# --------------------------------------------------------------------------- #
# Steps
# --------------------------------------------------------------------------- #
class ExportStep(ABC):
    """Base class for a single pipeline step operating on a shared state dict."""

    def should_run(self, state: Dict[str, Any]) -> bool:  # noqa: D401
        """Return True if this step should execute for the current state."""
        return True

    @abstractmethod
    def execute(self, state: Dict[str, Any]) -> Dict[str, Any]:
        """Run the step; return ``{'state': {...}, 'artifacts': [...]}``."""
        raise NotImplementedError


class ONNXExportStep(ExportStep):
    """Build the exporter and run the raw (legacy) torch.onnx.export."""

    def execute(self, state: Dict[str, Any]) -> Dict[str, Any]:
        cfg = state["config"]
        exporter = ONNXExporter(
            model=state["model"],
            dummy_input=cfg["dummy_input"],
            output_path=state["output_path"],
            opset_version=cfg.get("opset_version", 17),
            dynamic_axes=cfg.get("dynamic_axes"),
            input_names=cfg.get("input_names", ["input"]),
            output_names=cfg.get("output_names", ["output"]),
        )
        exporter._run_export()
        return {"state": {"exporter": exporter}, "artifacts": [Path(state["output_path"])]}


class SimplifyStep(ExportStep):
    """Simplify the exported graph (onnxsim optional)."""

    def execute(self, state: Dict[str, Any]) -> Dict[str, Any]:
        state["exporter"]._simplify()
        return {}


class ValidateStep(ExportStep):
    """Strict fp32 validation against the PyTorch reference (1e-5)."""

    def execute(self, state: Dict[str, Any]) -> Dict[str, Any]:
        state["exporter"]._validate(tolerance=1e-5)
        return {}


class QuantizeStep(ExportStep):
    """Optional INT8 dynamic quantization; promotes result to the deploy name."""

    def should_run(self, state: Dict[str, Any]) -> bool:
        return bool(state["config"].get("quantize", False))

    def execute(self, state: Dict[str, Any]) -> Dict[str, Any]:
        exporter: ONNXExporter = state["exporter"]
        quantized = exporter.quantize("dynamic")
        # Promote the quantized graph to the bare deploy basename (the shipped
        # artifact ships as <name>.onnx, not <name>.quantized.onnx).
        shutil.move(str(quantized), str(exporter.output_path))
        logger.info("Promoted quantized model to deploy basename %s", exporter.output_path)
        return {"state": {"quantized": True}}


class ValidateQuantizedStep(ExportStep):
    """Re-validate the quantized graph with a looser (inference-only) check."""

    def should_run(self, state: Dict[str, Any]) -> bool:
        return bool(state.get("quantized", False))

    def execute(self, state: Dict[str, Any]) -> Dict[str, Any]:
        # Quantization changes numerics, so the strict fp32 gate does not apply;
        # confirm the graph checks out and runs under the wasm/CPU EP.
        state["exporter"]._validate(tolerance=None)
        return {}


class MetadataStep(ExportStep):
    """Write the `<name>.metadata.json` build/audit sidecar."""

    def execute(self, state: Dict[str, Any]) -> Dict[str, Any]:
        exporter: ONNXExporter = state["exporter"]
        meta_cfg = state["config"].get("metadata", {})
        path = exporter.generate_metadata(meta_cfg)
        return {"artifacts": [path]}


# --------------------------------------------------------------------------- #
# Pipeline
# --------------------------------------------------------------------------- #
class ExportPipeline:
    """Ordered export pipeline; each step self-skips via ``should_run``."""

    def __init__(self, config: Optional[Dict[str, Any]] = None) -> None:
        self.config: Dict[str, Any] = dict(config or {})
        self.steps: List[ExportStep] = [
            ONNXExportStep(),
            SimplifyStep(),
            ValidateStep(),          # fp32 export, strict 1e-5 tolerance
            QuantizeStep(),          # optional INT8 (wasm/CPU only)
            ValidateQuantizedStep(),  # runs only if quantized; looser tolerance
            MetadataStep(),
        ]

    def run(self, model: nn.Module, output_dir: Union[str, Path]) -> List[Path]:
        """Run the full export pipeline; return the produced artifact paths."""
        output_dir = Path(output_dir)
        output_dir.mkdir(parents=True, exist_ok=True)

        output_path = self.config.get("output_path")
        if output_path is None:
            deploy_name = self.config.get("deploy_name")
            if not deploy_name:
                raise ExportError("ExportPipeline config needs 'deploy_name' or 'output_path'.")
            output_path = output_dir / f"{deploy_name}.onnx"
        output_path = Path(output_path)

        artifacts: List[Path] = []
        state: Dict[str, Any] = {
            "model": model,
            "config": self.config,
            "output_path": output_path,
        }
        for step in self.steps:
            if step.should_run(state):
                result = step.execute(state)
                artifacts.extend(result.get("artifacts", []))
                state.update(result.get("state", {}))

        return artifacts


# --------------------------------------------------------------------------- #
# Slot helper (used by scripts/export_all)
# --------------------------------------------------------------------------- #
def export_model_for_slot(
    model: nn.Module,
    deploy_name: str,
    task: str,
    scale: Optional[int] = None,
    out_dir: Union[str, Path] = "../public/models",
    quantize: bool = False,
    opset_version: int = 17,
    metadata: Optional[Dict[str, Any]] = None,
    in_channels: int = 3,
) -> Path:
    """Export ``model`` to ``<out_dir>/<deploy_name>.onnx`` for a deploy slot.

    Picks the dummy input and dynamic axes by ``task``:
      * denoise / sr (image ops): dynamic H/W, 64x64 dummy input.
      * segment: fixed 256x256 input, no dynamic axes.

    Returns the path to the shipped ``.onnx`` artifact.
    """
    out_dir = Path(out_dir)

    task = task.lower()
    if task == "segment":
        dummy_input = torch.rand(1, in_channels, 256, 256)
        dynamic_axes: Optional[Dict[str, Dict[int, str]]] = None
    elif task in {"denoise", "sr", "super_resolution", "superres"}:
        # in_channels defaults to 3 (sRGB); denoise-RAW packs Bayer -> 4 channels.
        dummy_input = torch.rand(1, in_channels, 64, 64)
        dynamic_axes = _IMAGE_DYNAMIC_AXES
    else:
        raise ExportError(f"Unknown export task '{task}' for slot '{deploy_name}'.")

    meta: Dict[str, Any] = {
        "model_name": deploy_name,
        "task": task,
        "architecture": type(model).__name__,
    }
    if scale is not None:
        meta["scale"] = scale
    if metadata:
        meta.update(metadata)

    config: Dict[str, Any] = {
        "deploy_name": deploy_name,
        "output_path": out_dir / f"{deploy_name}.onnx",
        "dummy_input": dummy_input,
        "opset_version": opset_version,
        "dynamic_axes": dynamic_axes,
        "input_names": ["input"],
        "output_names": ["output"],
        "quantize": quantize,
        "metadata": meta,
    }

    pipeline = ExportPipeline(config)
    pipeline.run(model, out_dir)
    return out_dir / f"{deploy_name}.onnx"
