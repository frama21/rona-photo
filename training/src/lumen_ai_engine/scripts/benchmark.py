"""Benchmark an exported ONNX model with ONNX Runtime.

Usage::

    python -m lumen_ai_engine.scripts.benchmark \
        --model ../public/models/denoise.onnx \
        --sizes 256x256 512x512 --iterations 50 --warmup 10 --report bench.json
"""

from __future__ import annotations

import argparse
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from lumen_ai_engine.benchmarks.inference_benchmark import InferenceBenchmark
from lumen_ai_engine.utils.logging import get_logger

logger = get_logger("lumen.benchmark")


def _parse_size(text: str) -> Tuple[int, int]:
    """Parse a ``HxW`` string into an ``(H, W)`` tuple."""
    h, _, w = text.lower().partition("x")
    return int(h), int(w)


def parse_args(argv: Optional[List[str]] = None) -> argparse.Namespace:
    """Parse command-line arguments."""
    parser = argparse.ArgumentParser(description="Benchmark an ONNX model with onnxruntime.")
    parser.add_argument("--model", "-m", required=True, help="Path to the .onnx model.")
    parser.add_argument(
        "--sizes",
        nargs="*",
        default=["256x256", "512x512"],
        metavar="HxW",
        help="Input sizes to benchmark (segmentation models ignore this: fixed 256).",
    )
    parser.add_argument("--iterations", type=int, default=50, help="Timed iterations per size.")
    parser.add_argument("--warmup", type=int, default=10, help="Warmup iterations per size.")
    parser.add_argument("--report", default=None, help="Optional JSON report output path.")
    return parser.parse_args(argv)


def main(argv: Optional[List[str]] = None) -> Dict[str, Any]:
    """Entry point: run the benchmark and optionally export a JSON report."""
    args = parse_args(argv)
    sizes = [_parse_size(s) for s in args.sizes]

    benchmark = InferenceBenchmark(
        model_path=Path(args.model),
        input_sizes=sizes,
        iterations=args.iterations,
        warmup=args.warmup,
    )
    results = benchmark.run()

    for size, stats in results.items():
        mean = stats.get("mean") or stats.get("mean_ms")
        p95 = stats.get("p95") or stats.get("p95_ms")
        logger.info("%s: mean=%.2f ms p95=%.2f ms", size, mean, p95)

    if args.report:
        benchmark.export_report(Path(args.report))
        logger.info("Wrote benchmark report to %s", args.report)
    return results


if __name__ == "__main__":  # pragma: no cover
    main()
