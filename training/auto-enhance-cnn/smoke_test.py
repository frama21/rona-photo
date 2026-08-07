"""
End-to-end smoke test of the training pipeline, with no dataset required.

Builds a small synthetic cache where each target is the *known* result of applying
a fixed parameter set through ``lumen_render``. The model therefore has something
genuinely recoverable to learn, so this checks three things at once:

  1. the cache / dataset / train / export scripts actually run,
  2. gradients flow all the way from the L1 loss back through the renderer, and
  3. the ONNX export matches PyTorch.

If the loss does not fall, something is wrong with the pipeline itself - not with
the dataset or the hyper-parameters.

    python smoke_test.py
"""

from __future__ import annotations

import subprocess
import sys
import tempfile
from pathlib import Path

import torch
from PIL import Image

from lumen_render import apply_light_color

HERE = Path(__file__).parent

# A deliberately obvious edit: brighten, warm up, add punch.
TARGET_PARAMS = {
    "exposure": 0.8, "contrast": 25.0, "highlights": -30.0, "shadows": 35.0,
    "whites": 10.0, "blacks": -10.0, "vibrance": 20.0, "saturation": 5.0,
    "temp": 7200.0, "tint": 12.0,
}


def make_cache(cache: Path, n: int = 40, size: int = 128) -> None:
    cache.mkdir(parents=True, exist_ok=True)
    g = torch.Generator().manual_seed(7)
    p = {k: torch.tensor([[float(v)]]) for k, v in TARGET_PARAMS.items()}

    for i in range(n):
        # Smooth low-frequency noise looks more like a photo than white noise, and
        # gives the tone curve something with real shadow/highlight structure.
        small = torch.rand(1, 3, 8, 8, generator=g)
        img = torch.nn.functional.interpolate(
            small, size=(size, size), mode="bicubic", align_corners=False
        ).clamp(0, 1)
        gt = apply_light_color(img, p)

        for tag, t in (("in", img), ("gt", gt)):
            arr = (t[0].permute(1, 2, 0) * 255).round().clamp(0, 255).to(torch.uint8).numpy()
            Image.fromarray(arr).save(cache / f"sample{i:03d}_{tag}.png")


def main() -> None:
    with tempfile.TemporaryDirectory() as td:
        tmp = Path(td)
        cache, out = tmp / "cache", tmp / "run"
        print("building synthetic cache...")
        make_cache(cache)

        print("\n--- train (8 epochs, tiny) ---")
        rc = subprocess.call([
            sys.executable, str(HERE / "train.py"),
            "--data", str(cache), "--out", str(out),
            "--epochs", "8", "--batch-size", "8", "--workers", "0",
            "--device", "cpu", "--lr", "3e-3",
            # Self-contained: skip the ImageNet weight download so this runs offline.
            # Real training should keep the pretrained backbone.
            "--no-pretrained",
        ])
        if rc != 0:
            sys.exit(f"train.py failed (rc={rc})")

        import json
        hist = json.loads((out / "history.json").read_text())
        first, last = hist[0]["train_l1"], hist[-1]["train_l1"]
        print(f"\ntrain_l1: {first:.5f} -> {last:.5f}")
        if last >= first:
            sys.exit("FAIL: loss did not decrease - gradients are not reaching the model")
        print("PASS: loss decreased through the differentiable renderer")

        print("\n--- export ---")
        rc = subprocess.call([
            sys.executable, str(HERE / "export_onnx.py"),
            "--ckpt", str(out / "best.pt"), "--out", str(tmp / "dist"),
        ])
        if rc != 0:
            sys.exit(f"export_onnx.py failed (rc={rc})")

        print("\n--- evaluate (report generation) ---")
        rc = subprocess.call([
            sys.executable, str(HERE / "evaluate.py"),
            "--ckpt", str(out / "best.pt"), "--data", str(cache),
            "--out", str(tmp / "reports"), "--device", "cpu",
            "--workers", "0", "--fit-steps", "40", "--batch-size", "4",
        ])
        if rc != 0:
            sys.exit(f"evaluate.py failed (rc={rc})")
        for f in ("report.md", "report.html", "report.pdf", "metrics.json"):
            p = tmp / "reports" / f
            if not p.exists() or p.stat().st_size == 0:
                sys.exit(f"FAIL: {f} missing or empty")
            print(f"  {f}: {p.stat().st_size/1024:.1f} KB")

        print("\nSMOKE TEST PASSED")


if __name__ == "__main__":
    main()
