"""Dataset tests: procedural (offline) fallback shapes/ranges + factory + loader.

Each dataset must run fully offline (no ``root``) via its procedural fallback
and yield CHW float32 tensors in [0, 1] with the contract-correct shapes.
"""

from __future__ import annotations

import pytest

torch = pytest.importorskip("torch")

from lumen_ai_engine.data.dataloader import create_dataloader
from lumen_ai_engine.datasets import (
    DenoiseDataset,
    SegmentationDataset,
    SuperResolutionDataset,
)
from lumen_ai_engine.datasets.factory import DatasetFactory


def _chw01(t: "torch.Tensor") -> bool:
    return t.dtype == torch.float32 and bool(t.min() >= 0.0) and bool(t.max() <= 1.0)


# --------------------------------------------------------------------------- #
# Denoise
# --------------------------------------------------------------------------- #
def test_denoise_procedural_pair() -> None:
    ds = DenoiseDataset(root="", image_size=64, length=4)
    assert ds.procedural and len(ds) == 4
    noisy, clean = ds[0]
    assert noisy.shape == (3, 64, 64)
    assert clean.shape == (3, 64, 64)
    assert _chw01(noisy) and _chw01(clean)


# --------------------------------------------------------------------------- #
# Super-resolution
# --------------------------------------------------------------------------- #
@pytest.mark.parametrize("scale", [2, 4])
def test_super_resolution_procedural_pair(scale: int) -> None:
    size = 64
    ds = SuperResolutionDataset(root="", scale=scale, image_size=size, length=4)
    assert ds.procedural
    lr, hr = ds[0]
    assert hr.shape == (3, size, size)
    assert lr.shape == (3, size // scale, size // scale)
    assert _chw01(lr) and _chw01(hr)


def test_super_resolution_rejects_indivisible_size() -> None:
    with pytest.raises(ValueError):
        SuperResolutionDataset(root="", scale=4, image_size=66)


# --------------------------------------------------------------------------- #
# Segmentation
# --------------------------------------------------------------------------- #
def test_segmentation_procedural_pair() -> None:
    ds = SegmentationDataset(root="", image_size=256, length=4)
    assert ds.procedural
    img, mask = ds[0]
    assert img.shape == (3, 256, 256)
    assert mask.shape == (1, 256, 256)
    assert _chw01(img)
    # Binary mask in {0, 1}.
    uniq = set(torch.unique(mask).tolist())
    assert uniq.issubset({0.0, 1.0})


def test_segmentation_invert_flips_mask() -> None:
    base = SegmentationDataset(root="", image_size=64, length=2)
    inv = SegmentationDataset(root="", image_size=64, length=2, invert=True)
    _, m0 = base[0]
    _, m1 = inv[0]
    assert torch.allclose(m1, 1.0 - m0)


# --------------------------------------------------------------------------- #
# Factory + DataLoader
# --------------------------------------------------------------------------- #
def test_factory_creates_registered_datasets() -> None:
    names = DatasetFactory.list_datasets()
    for expected in ("denoise", "super_resolution", "segmentation"):
        assert expected in names
    ds = DatasetFactory.create("denoise", root="", image_size=32, length=2)
    assert len(ds) == 2


def test_factory_unknown_raises() -> None:
    from lumen_ai_engine.datasets.factory import DatasetNotFoundError

    with pytest.raises(DatasetNotFoundError):
        DatasetFactory.create("nope")


def test_dataloader_batches_procedural_denoise() -> None:
    ds = DenoiseDataset(root="", image_size=32, length=8)
    loader = create_dataloader(
        ds, batch_size=4, num_workers=0, shuffle=False, pin_memory=False
    )
    noisy, clean = next(iter(loader))
    assert noisy.shape == (4, 3, 32, 32)
    assert clean.shape == (4, 3, 32, 32)
