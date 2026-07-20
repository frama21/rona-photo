"""ONNX export tests: torch -> ONNX -> onnxruntime with deploy-shape checks.

Verifies the frontend contract at the ONNX level: IO tensors named
``input``/``output``, opset 17, dynamic H/W for the image ops (denoise/SR) and
a fixed 256x256 for segmentation. Exports are exercised through both the raw
``ONNXExporter`` (legacy ``dynamo=False`` path) and the slot helper.
"""

from __future__ import annotations

import numpy as np
import pytest

torch = pytest.importorskip("torch")
onnx = pytest.importorskip("onnx")
ort = pytest.importorskip("onnxruntime")

import lumen_ai_engine.models  # noqa: F401  (populate registry)
from lumen_ai_engine.exporters.onnx_exporter import ONNXExporter
from lumen_ai_engine.exporters.pipeline import export_model_for_slot
from lumen_ai_engine.models.nafnet import build_nafnet
from lumen_ai_engine.models.plksr import build_plksr
from lumen_ai_engine.models.u2net import build_u2net

_IMAGE_DYNAMIC_AXES = {
    "input": {0: "batch", 2: "height", 3: "width"},
    "output": {0: "batch", 2: "height", 3: "width"},
}


def _session(path: str) -> "ort.InferenceSession":
    return ort.InferenceSession(str(path), providers=["CPUExecutionProvider"])


def _run(path: str, x: np.ndarray) -> np.ndarray:
    sess = _session(path)
    name = sess.get_inputs()[0].name
    return sess.run(None, {name: x.astype(np.float32)})[0]


# --------------------------------------------------------------------------- #
# Raw ONNXExporter (legacy exporter path)
# --------------------------------------------------------------------------- #
def test_export_nafnet_dynamic_hw(tmp_path) -> None:
    model = build_nafnet(width=8, num_blocks=2).eval()
    out = tmp_path / "denoise.onnx"
    exporter = ONNXExporter(
        model=model,
        dummy_input=torch.rand(1, 3, 64, 64),
        output_path=out,
        dynamic_axes=_IMAGE_DYNAMIC_AXES,
    )
    exporter.export()  # runs export + simplify + strict fp32 validate (+224 tile)

    model_proto = onnx.load(str(out))
    assert model_proto.opset_import[0].version == 17
    assert [i.name for i in model_proto.graph.input] == ["input"]
    assert [o.name for o in model_proto.graph.output] == ["output"]

    # Dynamic H/W: a size different from the 64x64 dummy must run and preserve size.
    y = _run(str(out), np.random.rand(1, 3, 96, 80))
    assert y.shape == (1, 3, 96, 80)


def test_export_plksr_x2_upscales(tmp_path) -> None:
    model = build_plksr(scale=2, width=8, num_blocks=2).eval()
    out = tmp_path / "superres-x2.onnx"
    ONNXExporter(
        model=model,
        dummy_input=torch.rand(1, 3, 64, 64),
        output_path=out,
        dynamic_axes=_IMAGE_DYNAMIC_AXES,
    ).export()

    y = _run(str(out), np.random.rand(1, 3, 48, 40))
    assert y.shape == (1, 3, 96, 80)


def test_export_plksr_x4_upscales(tmp_path) -> None:
    model = build_plksr(scale=4, width=8, num_blocks=2).eval()
    out = tmp_path / "superres-x4.onnx"
    ONNXExporter(
        model=model,
        dummy_input=torch.rand(1, 3, 64, 64),
        output_path=out,
        dynamic_axes=_IMAGE_DYNAMIC_AXES,
    ).export()

    y = _run(str(out), np.random.rand(1, 3, 32, 24))
    assert y.shape == (1, 3, 128, 96)


def test_export_u2net_fixed_256(tmp_path) -> None:
    model = build_u2net(num_classes=1, base_channels=8).eval()
    out = tmp_path / "segment-subject.onnx"
    ONNXExporter(
        model=model,
        dummy_input=torch.rand(1, 3, 256, 256),
        output_path=out,
        dynamic_axes=None,  # segmentation is fixed-size
    ).export()

    y = _run(str(out), np.random.rand(1, 3, 256, 256))
    assert y.shape == (1, 1, 256, 256)
    assert float(y.min()) >= 0.0 and float(y.max()) <= 1.0


def test_export_matches_torch_within_tolerance(tmp_path) -> None:
    """The strict fp32 gate: ORT output ~= torch output on the dummy input."""
    model = build_nafnet(width=8, num_blocks=2).eval()
    dummy = torch.rand(1, 3, 64, 64)
    out = tmp_path / "denoise.onnx"
    ONNXExporter(
        model=model,
        dummy_input=dummy,
        output_path=out,
        dynamic_axes=_IMAGE_DYNAMIC_AXES,
    ).export()  # export() would raise ExportError if diff >= 1e-5

    with torch.no_grad():
        torch_out = model(dummy).cpu().numpy()
    ort_out = _run(str(out), dummy.numpy())
    assert np.abs(ort_out - torch_out).max() < 1e-4


# --------------------------------------------------------------------------- #
# Slot helper (used by scripts/export_all)
# --------------------------------------------------------------------------- #
def test_export_model_for_slot_denoise(tmp_path) -> None:
    model = build_nafnet(width=8, num_blocks=1).eval()
    path = export_model_for_slot(
        model, deploy_name="denoise", task="denoise", out_dir=tmp_path
    )
    assert path.name == "denoise.onnx" and path.exists()
    y = _run(str(path), np.random.rand(1, 3, 128, 128))
    assert y.shape == (1, 3, 128, 128)


def test_export_model_for_slot_segment_fixed_256(tmp_path) -> None:
    model = build_u2net(num_classes=1, base_channels=8).eval()
    path = export_model_for_slot(
        model, deploy_name="segment-sky", task="segment", out_dir=tmp_path
    )
    assert path.name == "segment-sky.onnx" and path.exists()
    y = _run(str(path), np.random.rand(1, 3, 256, 256))
    assert y.shape == (1, 1, 256, 256)
