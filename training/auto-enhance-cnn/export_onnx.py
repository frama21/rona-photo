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
    print(f"arch={model.arch}  params={count_parameters(model):,}")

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


def check_contract(onnx_path: Path, ckpt: Path) -> None:
    """
    The app decodes exactly 10 outputs in PARAM_ORDER from an input named 'image'
    (src/features/ai/lib/auto-enhance-cnn.ts). A round-3 model may train fewer
    parameters; the ones it does not use must come out as exactly 0 (neutral), or the
    app would apply slider moves nobody trained. Fails the export if either breaks.
    """
    import onnxruntime as ort

    model, _ = load_checkpoint(ckpt)
    sess = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    assert [i.name for i in sess.get_inputs()] == ["image"], "input must be named 'image'"
    out = sess.run(["params"], {"image": np.random.rand(2, 3, 224, 224).astype(np.float32)})[0]
    assert out.shape == (2, len(PARAM_ORDER)), f"output shape {out.shape} != (2, 10)"
    inactive = [i for i, k in enumerate(PARAM_ORDER) if k not in model.arch["active"]]
    if inactive:
        worst = float(np.abs(out[:, inactive]).max())
        assert worst == 0.0, f"inactive outputs are not exactly 0 (max {worst})"
    print(f"contract OK: input 'image', output (N, 10), inactive "
          f"{[PARAM_ORDER[i] for i in inactive] or 'none'} == 0")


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
    check_contract(fp32, args.ckpt)

    f16 = quantise_fp16(fp32)
    check_contract(f16, args.ckpt)
    print(f"fp32 vs fp16  max|delta| = {drift(fp32, f16):.2e}  "
          f"(in slider units, x100 for the -100..100 params)")

    i8 = quantise_int8(fp32)
    if i8:
        d8 = drift(fp32, i8)
        print(f"fp32 vs int8  max|delta| = {d8:.2e}  "
              f"(in slider units, x100 for the -100..100 params)")
        # Measured in round 3 on r2_big with onnxruntime 1.30: 0.69 (= up to ~69 slider
        # points), not the ~6e-05 the round-1 README reported. Ship fp16.
        if d8 > 0.01:
            print(f"WARNING: int8 drift {d8:.2f} is far above fp16's - DO NOT ship the int8 file.")

    (args.out / "param_spec.json").write_text(
        json.dumps({"order": PARAM_ORDER, "spec": PARAM_SPEC}, indent=2)
    )
    print("\nwrote param_spec.json - mirror these ranges in the TypeScript decoder.")


if __name__ == "__main__":
    main()
