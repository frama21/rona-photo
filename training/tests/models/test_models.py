"""Model tests: forward shapes/ranges and registry behaviour.

Covers the frontend contract at the tensor level: NAFNet is a same-size
denoiser clamped to [0, 1]; PLKSR upscales by its integer scale; U2Net is a
sigmoid single-channel mask at a fixed 256x256. The registry must create the
three arches by name and raise ``ModelNotFoundError`` for unknown names.
"""

from __future__ import annotations

import pytest

torch = pytest.importorskip("torch")

# Importing the package runs the ``@ModelRegistry.register`` decorators.
import lumen_ai_engine.models  # noqa: F401  (side-effect: populate registry)
from lumen_ai_engine.models.nafnet import NAFNet, build_nafnet
from lumen_ai_engine.models.plksr import PLKSR, build_plksr
from lumen_ai_engine.models.registry import ModelRegistry
from lumen_ai_engine.models.u2net import U2Net, build_u2net
from lumen_ai_engine.utils.errors import ModelNotFoundError


def _in01(t: "torch.Tensor") -> bool:
    return bool(t.min() >= 0.0) and bool(t.max() <= 1.0)


# --------------------------------------------------------------------------- #
# NAFNet (denoise)
# --------------------------------------------------------------------------- #
def test_nafnet_forward_shape_and_range() -> None:
    model = build_nafnet(width=8, num_blocks=2).eval()
    x = torch.rand(1, 3, 32, 32)
    with torch.no_grad():
        y = model(x)
    assert y.shape == (1, 3, 32, 32)
    assert _in01(y), "NAFNet output must be clamped to [0, 1]"


def test_nafnet_dynamic_hw() -> None:
    model = build_nafnet(width=8, num_blocks=2).eval()
    with torch.no_grad():
        y = model(torch.rand(1, 3, 48, 40))
    assert y.shape == (1, 3, 48, 40)


# --------------------------------------------------------------------------- #
# PLKSR (super-resolution)
# --------------------------------------------------------------------------- #
def test_plksr_scale2_shape_and_range() -> None:
    model = build_plksr(scale=2, width=8, num_blocks=2).eval()
    x = torch.rand(1, 3, 16, 16)
    with torch.no_grad():
        y = model(x)
    assert y.shape == (1, 3, 32, 32)
    assert _in01(y)


def test_plksr_scale4_shape() -> None:
    model = build_plksr(scale=4, width=8, num_blocks=2).eval()
    with torch.no_grad():
        y = model(torch.rand(1, 3, 16, 16))
    assert y.shape == (1, 3, 64, 64)


def test_plksr_rejects_bad_scale() -> None:
    with pytest.raises(ValueError):
        PLKSR(scale=3)


# --------------------------------------------------------------------------- #
# U2Net (segmentation)
# --------------------------------------------------------------------------- #
def test_u2net_forward_shape_and_range() -> None:
    model = build_u2net(num_classes=1, base_channels=8).eval()
    x = torch.rand(1, 3, 256, 256)
    with torch.no_grad():
        y = model(x)
    assert y.shape == (1, 1, 256, 256)
    assert _in01(y), "U2Net output is a sigmoid probability in [0, 1]"


# --------------------------------------------------------------------------- #
# Registry
# --------------------------------------------------------------------------- #
def test_registry_lists_all_arches() -> None:
    names = ModelRegistry.list_models()
    for expected in ("nafnet", "plksr", "u2net"):
        assert expected in names


def test_registry_create_returns_correct_types() -> None:
    assert isinstance(ModelRegistry.create("nafnet", width=8, num_blocks=1), NAFNet)
    assert isinstance(ModelRegistry.create("plksr", scale=2, width=8, num_blocks=1), PLKSR)
    assert isinstance(ModelRegistry.create("u2net", base_channels=8), U2Net)


def test_registry_metadata_tasks() -> None:
    assert ModelRegistry.get_metadata("nafnet")["task"] == "denoise"
    assert ModelRegistry.get_metadata("plksr")["task"] == "sr"
    assert ModelRegistry.get_metadata("u2net")["task"] == "segment"


def test_registry_unknown_name_raises() -> None:
    with pytest.raises(ModelNotFoundError):
        ModelRegistry.create("does-not-exist")
