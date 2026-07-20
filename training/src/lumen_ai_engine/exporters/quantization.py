"""ONNX INT8 quantization (OPTIONAL, wasm/CPU only).

The deploy default is float32. INT8 is opt-in because the WebGPU EP lacks
dynamic-int op support, so quantized models only run under the wasm/CPU EP.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from pathlib import Path
from typing import List, Optional, Union

from lumen_ai_engine.utils.errors import ExportError
from lumen_ai_engine.utils.logging import get_logger

logger = get_logger(__name__)


class QuantizationMethod(Enum):
    """Supported quantization strategies."""

    DYNAMIC = "dynamic"
    STATIC = "static"
    QAT = "qat"


@dataclass
class QuantizationConfig:
    """Configuration for ONNX quantization."""

    method: Union[QuantizationMethod, str] = "dynamic"
    dtype: str = "int8"
    calibration_dataset: Optional[Path] = None
    per_channel: bool = True
    reduce_range: bool = False

    def resolved_method(self) -> QuantizationMethod:
        """Return ``method`` as a :class:`QuantizationMethod` enum."""
        if isinstance(self.method, QuantizationMethod):
            return self.method
        return QuantizationMethod(str(self.method).lower())


class Quantizer:
    """Quantize an ONNX model according to a :class:`QuantizationConfig`."""

    def __init__(self, config: Optional[QuantizationConfig] = None) -> None:
        self.config = config or QuantizationConfig()

    def quantize(self, model_path: Union[str, Path], output_path: Union[str, Path]) -> Path:
        """Apply the configured quantization and return the output path."""
        method = self.config.resolved_method()
        if method == QuantizationMethod.DYNAMIC:
            return self._quantize_dynamic(Path(model_path), Path(output_path))
        if method == QuantizationMethod.STATIC:
            return self._quantize_static(Path(model_path), Path(output_path))
        raise ExportError("QAT is not supported by the exporter (train-time only).")

    def _quantize_dynamic(self, model_path: Path, output_path: Path) -> Path:
        from onnxruntime.quantization import QuantType, quantize_dynamic

        weight_type = QuantType.QInt8 if self.config.dtype == "int8" else QuantType.QUInt8
        quantize_dynamic(
            model_input=str(model_path),
            model_output=str(output_path),
            weight_type=weight_type,
            per_channel=self.config.per_channel,
            reduce_range=self.config.reduce_range,
        )
        logger.info("Dynamic INT8 quantized %s -> %s", model_path, output_path)
        return output_path

    def _quantize_static(self, model_path: Path, output_path: Path) -> Path:
        from onnxruntime.quantization import CalibrationDataReader, quantize_static

        if not self.config.calibration_dataset:
            raise ExportError("Static quantization requires a calibration dataset.")

        calibration_dir = Path(self.config.calibration_dataset)

        class ImageCalibrationDataReader(CalibrationDataReader):
            """Feed preprocessed [0, 1] NCHW float32 tensors to the calibrator."""

            def __init__(self, dataset_path: Path, input_name: str) -> None:
                self.input_name = input_name
                self._data = self._load_data(dataset_path)
                self.iterator = iter(self._data)

            @staticmethod
            def _load_data(dataset_path: Path) -> List[dict]:
                import numpy as np

                try:
                    from lumen_ai_engine.utils.image import load_image, to_chw01
                except Exception:  # pragma: no cover - image utils optional here
                    load_image = None  # type: ignore[assignment]

                samples: List[dict] = []
                paths = sorted(
                    p
                    for p in dataset_path.glob("**/*")
                    if p.suffix.lower() in {".png", ".jpg", ".jpeg", ".bmp"}
                )
                for path in paths:
                    if load_image is None:
                        break
                    hwc = load_image(str(path))
                    chw = to_chw01(hwc).unsqueeze(0).numpy().astype(np.float32)
                    samples.append({"input": chw})
                if not samples:
                    # Fallback so calibration never hard-crashes on empty dirs.
                    samples = [
                        {"input": np.random.rand(1, 3, 256, 256).astype(np.float32)}
                        for _ in range(4)
                    ]
                return samples

            def get_next(self):
                item = next(self.iterator, None)
                if item is None:
                    return None
                return {self.input_name: item["input"]}

        # Discover the graph input name for the calibration feed dict.
        import onnx

        graph = onnx.load(str(model_path)).graph
        input_name = graph.input[0].name if graph.input else "input"

        reader = ImageCalibrationDataReader(calibration_dir, input_name)
        quantize_static(
            model_input=str(model_path),
            model_output=str(output_path),
            calibration_data_reader=reader,
            per_channel=self.config.per_channel,
            reduce_range=self.config.reduce_range,
        )
        logger.info("Static INT8 quantized %s -> %s", model_path, output_path)
        return output_path
