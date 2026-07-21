"""PyTorch -> ONNX exporter for ONNX Runtime Web.

The exporter forces the legacy TorchScript-based exporter (``dynamo=False``) so
the emitted graph uses classic ops that ONNX Runtime Web (WebGPU / WASM EPs)
consumes reliably (e.g. PixelShuffle -> DepthToSpace). IO tensors are named
``input`` / ``output``, opset 17, float32, input range ``[0, 1]``.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Dict, List, Optional, Union

import numpy as np
import onnx
import torch

from lumen_ai_engine.utils.errors import ExportError
from lumen_ai_engine.utils.logging import get_logger

logger = get_logger(__name__)


class ONNXExporter:
    """Export a PyTorch model to ONNX with simplification and validation."""

    def __init__(
        self,
        model: torch.nn.Module,
        dummy_input: torch.Tensor,
        output_path: Union[str, Path],
        opset_version: int = 17,
        dynamic_axes: Optional[Dict[str, Dict[int, str]]] = None,
        input_names: Optional[List[str]] = None,
        output_names: Optional[List[str]] = None,
    ) -> None:
        self.model = model
        self.dummy_input = dummy_input
        self.output_path = Path(output_path)
        self.opset_version = opset_version
        self.dynamic_axes = dynamic_axes or {}
        self.input_names = input_names or ["input"]
        self.output_names = output_names or ["output"]

    # ------------------------------------------------------------------ #
    # Full flow
    # ------------------------------------------------------------------ #
    def export(self) -> Path:
        """Run raw export -> simplify -> validate; return the output path."""
        self._run_export()
        self._simplify()
        self._validate(tolerance=1e-5)
        return self.output_path

    # ------------------------------------------------------------------ #
    # Granular steps (also driven individually by ExportPipeline)
    # ------------------------------------------------------------------ #
    def _run_export(self) -> Path:
        """Export to ONNX, forcing the legacy TorchScript exporter."""
        self.model.eval()
        self.output_path.parent.mkdir(parents=True, exist_ok=True)

        export_kwargs = dict(
            export_params=True,
            opset_version=self.opset_version,
            do_constant_folding=True,
            input_names=self.input_names,
            output_names=self.output_names,
            dynamic_axes=self.dynamic_axes,
        )
        try:
            try:
                # Newer torch: explicitly opt out of the TorchDynamo exporter.
                torch.onnx.export(
                    self.model,
                    self.dummy_input,
                    str(self.output_path),
                    dynamo=False,
                    **export_kwargs,
                )
            except TypeError:
                # Older torch has no `dynamo` kwarg; it is legacy by default.
                torch.onnx.export(
                    self.model,
                    self.dummy_input,
                    str(self.output_path),
                    **export_kwargs,
                )
        except ExportError:
            raise
        except Exception as exc:  # pragma: no cover - defensive
            raise ExportError(f"ONNX export failed for {self.output_path}: {exc}") from exc

        logger.info("Exported ONNX model to %s", self.output_path)
        return self.output_path

    def _simplify(self) -> None:
        """Simplify the ONNX graph via onnxsim, in an ISOLATED subprocess.

        onnxsim is a native (C++) tool that can **segfault** on some graphs /
        platforms — a crash a Python ``try/except`` cannot catch (it kills the
        interpreter). We therefore run it in a child process; on any failure
        (crash, timeout, non-zero) we keep the unsimplified graph, which is
        valid and ORT-Web-runnable. Simplification is a best-effort optimization,
        never required for correctness.
        """
        try:
            import onnxsim  # noqa: F401  (presence check only)
        except ImportError:
            logger.info("onnxsim not installed; skipping simplification.")
            return

        import subprocess
        import sys

        path = str(self.output_path)
        code = (
            "import sys, onnx, onnxsim\n"
            "m = onnx.load(sys.argv[1])\n"
            "ms, ok = onnxsim.simplify(m)\n"
            "onnx.save(ms, sys.argv[1]) if ok else sys.exit(2)\n"
        )
        try:
            res = subprocess.run(
                [sys.executable, "-c", code, path], capture_output=True, timeout=120
            )
            if res.returncode == 0:
                logger.info("Simplified ONNX model %s", self.output_path)
            else:
                logger.warning(
                    "onnxsim did not simplify (rc=%s); keeping unsimplified model.",
                    res.returncode,
                )
        except Exception as exc:  # pragma: no cover - defensive
            logger.warning("Simplification error (%s); keeping unsimplified model.", exc)

    def _validate(self, tolerance: Optional[float] = 1e-5) -> None:
        """Validate the ONNX model with onnx.checker and an ORT inference run.

        When ``tolerance`` is a float, the ORT output is compared against the
        PyTorch reference and must match within ``tolerance`` (fp32 gate). When
        ``tolerance`` is ``None`` (e.g. for quantized graphs) only the checker
        and an inference run are exercised. For dynamic-H/W models the model is
        additionally run at a non-multiple tile size (224x224).
        """
        import onnxruntime as ort

        onnx.checker.check_model(str(self.output_path))

        # Mirror the frontend EP order: WebGPU first, wasm/CPU fallback. Python
        # ORT exposes CPU (== wasm kernels) and, on a WebGPU build, WebGpu.
        available = ort.get_available_providers()
        providers = [
            p for p in ("WebGpuExecutionProvider", "CPUExecutionProvider") if p in available
        ] or ["CPUExecutionProvider"]

        session = ort.InferenceSession(str(self.output_path), providers=providers)
        input_name = session.get_inputs()[0].name
        x = self.dummy_input.detach().cpu().numpy().astype(np.float32)
        outputs = session.run(None, {input_name: x})

        if tolerance is not None:
            with torch.no_grad():
                torch_out = self.model(self.dummy_input)
            diff = float(np.abs(outputs[0] - torch_out.detach().cpu().numpy()).max())
            if diff >= tolerance:
                raise ExportError(
                    f"ONNX output mismatch for {self.output_path}: {diff} >= {tolerance}"
                )
            logger.info("Validated %s (max|ort-torch|=%.3e)", self.output_path, diff)
        else:
            logger.info("Validated %s (inference-only)", self.output_path)

        # Frontend tiles image-op models at 224px (non-multiple of 32/64); make
        # sure dynamic H/W + PixelShuffle behave at arbitrary sizes.
        if self.dynamic_axes:
            in_ch = int(self.dummy_input.shape[1])
            tile = np.random.rand(1, in_ch, 224, 224).astype(np.float32)
            session.run(None, {input_name: tile})
            logger.info("Validated dynamic-shape run at 224x224 for %s", self.output_path)

    # ------------------------------------------------------------------ #
    # Quantization (OPTIONAL, wasm/CPU only)
    # ------------------------------------------------------------------ #
    def quantize(self, method: str = "dynamic") -> Path:
        """Dynamic INT8 quantization. OPTIONAL and wasm/CPU-only.

        Returns the path to the quantized ``<name>.quantized.onnx`` file. The
        deploy default is float32; INT8 is opt-in because the WebGPU EP lacks
        dynamic-int op support.
        """
        from onnxruntime.quantization import QuantType, quantize_dynamic

        quantized_path = self.output_path.with_suffix(".quantized.onnx")

        if method == "dynamic":
            quantize_dynamic(
                model_input=str(self.output_path),
                model_output=str(quantized_path),
                weight_type=QuantType.QInt8,
            )
        else:
            raise ExportError(f"Unsupported quantization method: {method}")

        logger.info("Quantized (int8/%s) -> %s", method, quantized_path)
        return quantized_path

    # ------------------------------------------------------------------ #
    # Metadata sidecar
    # ------------------------------------------------------------------ #
    def generate_metadata(
        self, config: Dict[str, Any], extra: Optional[Dict[str, Any]] = None
    ) -> Path:
        """Write ``<output_path>.metadata.json`` (build/audit sidecar).

        NOTE: the frontend does NOT load this; the shipped artifact is the bare
        ``<name>.onnx`` alone. Preprocessing is fixed to mean ``[0, 0, 0]`` /
        std ``[1, 1, 1]`` / input range ``[0, 1]``; postprocessing output range
        ``[0, 1]`` with clip.
        """
        import onnxruntime as ort

        session = ort.InferenceSession(
            str(self.output_path), providers=["CPUExecutionProvider"]
        )
        input_meta = session.get_inputs()[0]
        output_meta = session.get_outputs()[0]

        preprocessing = {
            "mean": [0, 0, 0],
            "std": [1, 1, 1],
            "input_range": "[0, 1]",
            "color_space": "RGB",
        }
        preprocessing.update(config.get("preprocessing", {}))

        postprocessing = {"output_range": "[0, 1]", "clip": True}
        postprocessing.update(config.get("postprocessing", {}))

        metadata: Dict[str, Any] = {
            "model_name": config.get("model_name", "unknown"),
            "task": config.get("task", "unknown"),
            "architecture": config.get("architecture", "unknown"),
            "version": config.get("version", "1.0.0"),
            "onnx": {
                "opset_version": self.opset_version,
                "input_shape": list(input_meta.shape),
                "output_shape": list(output_meta.shape),
                "dynamic_axes": self.dynamic_axes,
            },
            "preprocessing": preprocessing,
            "postprocessing": postprocessing,
            "performance": config.get("performance", {}),
            "metrics": config.get("metrics", {}),
        }
        if extra:
            metadata.update(extra)

        # Sidecar sits next to the shipped artifact: <output_path>.metadata.json
        metadata_path = Path(str(self.output_path) + ".metadata.json")
        with open(metadata_path, "w") as f:
            json.dump(metadata, f, indent=2)

        logger.info("Wrote metadata sidecar %s", metadata_path)
        return metadata_path
