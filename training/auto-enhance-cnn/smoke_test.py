"""
End-to-end smoke test of the training pipeline, with no dataset required.

Builds a small synthetic cache where each target is the *known* result of applying
a fixed parameter set through ``lumen_render``. The model therefore has something
genuinely recoverable to learn, so this checks three things at once:

  1. the cache / dataset / train / export scripts actually run,
  2. gradients flow all the way from the L1 loss back through the renderer, and
  3. the ONNX export matches PyTorch and keeps the app's I/O contract.

Round 3 additions exercised here: cache_meta.json, photometric input augmentation, the
statistics branch + max pooling, the Auto-scope parameter mask, EMA, the train/val/test
split.json, test-split evaluation with the heuristic/CNN/blend and EV-consistency
sections, the sweep runner (dry run), and loading/exporting the shipped r2_big checkpoint.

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

# A deliberately obvious edit inside the app's Auto scope (no white balance, which the
# default --params light,vibsat cannot reach): brighten, add punch, lift shadows.
TARGET_PARAMS = {
    "exposure": 0.8, "contrast": 25.0, "highlights": -30.0, "shadows": 35.0,
    "whites": 10.0, "blacks": -10.0, "vibrance": 20.0, "saturation": 5.0,
    "temp": 5500.0, "tint": 0.0,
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

    from dataset import write_cache_meta
    write_cache_meta(cache, {"input_render": "app", "experts": ["C"], "cache_long_edge": size,
                             "note": "synthetic smoke-test cache"})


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
            # ~4 steps per epoch here, so the real default (0.999, ~1000 steps) would
            # leave the saved EMA weights at their initial values.
            "--ema", "0.9", "--freeze-epochs", "1", "--patience", "0",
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
        split = json.loads((out / "split.json").read_text())
        if set(split["test"]) & set(split["train"]) or not split["test"]:
            sys.exit("FAIL: split.json test set missing or overlapping train")
        print(f"PASS: split.json train/val/test = {len(split['train'])}/{len(split['val'])}/{len(split['test'])}")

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
        m = json.loads((tmp / "reports" / "metrics.json").read_text())
        for key in ("ships", "cnn_trust_recommended", "ev_consistency", "overfitting"):
            if not m.get(key):
                sys.exit(f"FAIL: metrics.json has no {key!r}")
        if m["meta"]["split_evaluated"] != "test":
            sys.exit("FAIL: headline numbers are not on the test split")
        print(f"PASS: test-split report with blend table, trust weights "
              f"{m['cnn_trust_recommended']} and EV consistency "
              f"{m['ev_consistency']['exposure_error_ev']:.3f} EV")

        print("\n--- sweep runner (dry run) ---")
        rc = subprocess.call([sys.executable, str(HERE / "sweep.py"), "--data", str(cache),
                              "--out", str(tmp / "sweep"), "--seeds", "0", "--dry-run"])
        if rc != 0:
            sys.exit(f"sweep.py --dry-run failed (rc={rc})")

        print("\n--- shipped r2_big checkpoint still loads and exports ---")
        r2 = HERE / "runs" / "r2_big" / "best.pt"
        if r2.exists():
            rc = subprocess.call([sys.executable, str(HERE / "export_onnx.py"),
                                  "--ckpt", str(r2), "--out", str(tmp / "dist_r2")])
            if rc != 0:
                sys.exit(f"export of r2_big failed (rc={rc})")

        print("\nSMOKE TEST PASSED")


if __name__ == "__main__":
    main()
