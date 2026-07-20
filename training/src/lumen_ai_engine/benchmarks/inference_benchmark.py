"""ONNX Runtime inference benchmarking."""
from __future__ import annotations

import json
import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple, Union

import numpy as np

from lumen_ai_engine.utils.logging import get_logger


class InferenceBenchmark:
    """Measure ONNX inference latency across input sizes via onnxruntime.

    Timings are reported in milliseconds. For dynamic-H/W models each size in
    ``input_sizes`` is exercised directly; fixed-size models should be passed
    only their supported size (e.g. ``[(256, 256)]`` for segmentation).
    """

    def __init__(
        self,
        model_path: Union[str, Path],
        input_sizes: Optional[List[Tuple[int, int]]] = None,
        iterations: int = 50,
        warmup: int = 10,
        providers: Optional[List[str]] = None,
        logger: Optional[Any] = None,
    ) -> None:
        self.model_path = Path(model_path)
        self.input_sizes = list(input_sizes) if input_sizes else [(256, 256), (512, 512)]
        self.iterations = iterations
        self.warmup = warmup
        self.providers = providers
        self.logger = logger or get_logger("lumen.benchmark")

    def _make_session(self):
        import onnxruntime as ort

        providers = self.providers or ["CPUExecutionProvider"]
        available = ort.get_available_providers()
        providers = [p for p in providers if p in available] or ["CPUExecutionProvider"]
        return ort.InferenceSession(str(self.model_path), providers=providers)

    def run(self) -> Dict[str, Dict[str, float]]:
        """Benchmark each configured input size.

        Returns a mapping ``"{h}x{w}" -> {mean,std,min,max,p50,p95,p99}`` (ms).
        Sizes the model rejects are recorded with an ``error`` key instead.
        """
        session = self._make_session()
        input_name = session.get_inputs()[0].name

        results: Dict[str, Dict[str, float]] = {}
        for h, w in self.input_sizes:
            key = f"{h}x{w}"
            dummy = np.random.rand(1, 3, h, w).astype(np.float32)
            try:
                for _ in range(self.warmup):
                    session.run(None, {input_name: dummy})

                times: List[float] = []
                for _ in range(self.iterations):
                    start = time.perf_counter()
                    session.run(None, {input_name: dummy})
                    times.append(time.perf_counter() - start)

                arr = np.asarray(times) * 1000.0
                results[key] = {
                    "mean_ms": float(np.mean(arr)),
                    "std_ms": float(np.std(arr)),
                    "min_ms": float(np.min(arr)),
                    "max_ms": float(np.max(arr)),
                    "p50_ms": float(np.percentile(arr, 50)),
                    "p95_ms": float(np.percentile(arr, 95)),
                    "p99_ms": float(np.percentile(arr, 99)),
                }
                self.logger.info(
                    "[benchmark] %s mean=%.3fms p95=%.3fms",
                    key,
                    results[key]["mean_ms"],
                    results[key]["p95_ms"],
                )
            except Exception as exc:  # noqa: BLE001 - report per-size failure
                self.logger.warning("[benchmark] size %s failed: %s", key, exc)
                results[key] = {"error": str(exc)}
        return results

    def export_report(self, output_path: Union[str, Path]) -> Dict[str, Any]:
        """Run the benchmark and write a JSON report; returns the report dict."""
        output_path = Path(output_path)
        report: Dict[str, Any] = {
            "model": str(self.model_path),
            "input_sizes": [list(s) for s in self.input_sizes],
            "iterations": self.iterations,
            "warmup": self.warmup,
            "results": self.run(),
        }
        output_path.parent.mkdir(parents=True, exist_ok=True)
        with open(output_path, "w", encoding="utf-8") as f:
            json.dump(report, f, indent=2)
        return report
