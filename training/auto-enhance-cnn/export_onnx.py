"""
Export the trained model to ONNX, verify parity, quantise, and re-verify.

The exported graph takes plain [0,1] RGB NCHW (ImageNet normalisation is inside the
model) and returns 10 values in [-1,1] in ``PARAM_ORDER``. The TypeScript side only
has to resize to 224x224, transpose to CHW, and inverse-scale the outputs using the
same PARAM_SPEC ranges.

Usage:
    python export_onnx.py --ckpt runs/v1/best.pt --out models/
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import torch

from model import PARAM_ORDER, PARAM_SPEC, count_parameters, load_checkpoint

OPSET = 17  # comfortably inside what onnxruntime-web 1.27 supports


def size_mb(p: Path) -> float:
    return p.stat().st_size / 1e6


def export(ckpt: Path, out_dir: Path) -> Path:
    out_dir.mkdir(parents=True, exist_ok=True)
    # Architecture is inferred from the checkpoint, so runs that varied head_dim
    # export correctly instead of failing on a size mismatch.
    model, _ = load_checkpoint(ckpt)
    model.eval()
    print(f"head_dim={model.head[0].out_features}  params={count_parameters(model):,}")

    dummy = torch.rand(1, 3, 224, 224)
    fp32 = out_dir / "auto-enhance-cnn.onnx"
    kwargs = dict(
        input_names=["image"], output_names=["params"],
        dynamic_axes={"image": {0: "batch"}, "params": {0: "batch"}},
        opset_version=OPSET, do_constant_folding=True,
    )
    try:
        # torch>=2.6 defaults to the dynamo exporter, whose graphs currently trip
        # onnxruntime's shape inference during int8 quantisation. The legacy
        # TorchScript exporter emits the plainer graph that onnxruntime-web is
        # best tested against, so prefer it and fall back if it is gone.
        torch.onnx.export(model, dummy, str(fp32), dynamo=False, **kwargs)
    except TypeError:
        torch.onnx.export(model, dummy, str(fp32), **kwargs)
    print(f"exported {fp32}  ({size_mb(fp32):.2f} MB)")
    return fp32


def parity(onnx_path: Path, ckpt: Path, n: int = 16) -> float:
    """Max abs difference between PyTorch and onnxruntime on random inputs."""
    import onnxruntime as ort

    model, _ = load_checkpoint(ckpt)
    model.eval()

    sess = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    worst = 0.0
    for _ in range(n):
        x = torch.rand(1, 3, 224, 224)
        with torch.no_grad():
            ref = model(x).numpy()
        got = sess.run(["params"], {"image": x.numpy()})[0]
        worst = max(worst, float(np.abs(ref - got).max()))
    return worst


def quantise_fp16(fp32: Path) -> Path:
    import onnx
    from onnxconverter_common import float16

    m = onnx.load(str(fp32))
    m16 = float16.convert_float_to_float16(m, keep_io_types=True)
    out = fp32.with_name("auto-enhance-cnn.fp16.onnx")
    onnx.save(m16, str(out))
    print(f"fp16 -> {out}  ({size_mb(out):.2f} MB)")
    return out


def quantise_int8(fp32: Path) -> Path | None:
    """
    Optional. fp16 already lands inside the size budget, so an int8 failure is
    reported and skipped rather than failing the whole export.
    """
    try:
        from onnxruntime.quantization import QuantType, quantize_dynamic
    except ImportError:
        print("onnxruntime.quantization unavailable; skipping int8")
        return None
    out = fp32.with_name("auto-enhance-cnn.int8.onnx")
    try:
        quantize_dynamic(str(fp32), str(out), weight_type=QuantType.QUInt8)
    except Exception as e:
        print(f"int8 quantisation SKIPPED - {type(e).__name__}: {e}")
        out.unlink(missing_ok=True)
        return None
    print(f"int8 -> {out}  ({size_mb(out):.2f} MB)")
    return out


def drift(a: Path, b: Path, n: int = 16) -> float:
    """Max abs output difference between two ONNX graphs on identical inputs."""
    import onnxruntime as ort

    sa = ort.InferenceSession(str(a), providers=["CPUExecutionProvider"])
    sb = ort.InferenceSession(str(b), providers=["CPUExecutionProvider"])
    worst = 0.0
    for _ in range(n):
        x = np.random.rand(1, 3, 224, 224).astype(np.float32)
        ra = sa.run(["params"], {"image": x})[0]
        rb = sb.run(["params"], {"image": x})[0]
        worst = max(worst, float(np.abs(ra - rb).max()))
    return worst


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--ckpt", type=Path, required=True)
    ap.add_argument("--out", type=Path, default=Path("models"))
    args = ap.parse_args()

    fp32 = export(args.ckpt, args.out)
    print(f"PyTorch vs ONNX max|delta| = {parity(fp32, args.ckpt):.2e}")

    f16 = quantise_fp16(fp32)
    print(f"fp32 vs fp16  max|delta| = {drift(fp32, f16):.2e}  "
          f"(in slider units, x100 for the -100..100 params)")

    i8 = quantise_int8(fp32)
    if i8:
        print(f"fp32 vs int8  max|delta| = {drift(fp32, i8):.2e}  "
              f"(in slider units, x100 for the -100..100 params)")

    (args.out / "param_spec.json").write_text(
        json.dumps({"order": PARAM_ORDER, "spec": PARAM_SPEC}, indent=2)
    )
    print("\nwrote param_spec.json - mirror these ranges in the TypeScript decoder.")


if __name__ == "__main__":
    main()
