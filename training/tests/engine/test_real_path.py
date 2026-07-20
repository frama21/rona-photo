"""Regression test for the REAL training path: on-disk data + DataPipeline
transform (paired geometric aug) + train/val split + a trainer step. This path
was previously untested (the transform desynced pairs / mangled dtypes); keep it
covered so that never regresses. Skipped without torch."""

from pathlib import Path

import numpy as np
import pytest

pytest.importorskip("torch")
import torch  # noqa: E402
from omegaconf import OmegaConf  # noqa: E402
from PIL import Image  # noqa: E402

import lumen_ai_engine.models  # noqa: E402,F401  (register archs)
from lumen_ai_engine.data.dataloader import create_dataloader  # noqa: E402
from lumen_ai_engine.engine.data_pipeline import DataPipeline  # noqa: E402
from lumen_ai_engine.models.registry import ModelRegistry  # noqa: E402
from lumen_ai_engine.trainers.denoise import DenoiseTrainer  # noqa: E402
from lumen_ai_engine.trainers.segmentation import SegmentationTrainer  # noqa: E402
from lumen_ai_engine.trainers.super_resolution import SRTrainer  # noqa: E402


def _img(p: Path, size: int) -> None:
    Image.fromarray((np.random.rand(size, size, 3) * 255).astype("uint8")).save(p)


def _mask(p: Path, size: int) -> None:
    Image.fromarray(((np.random.rand(size, size) > 0.5) * 255).astype("uint8")).save(p)


def _base_cfg(task, model, root, image_size, **data_extra):
    return OmegaConf.create(
        {
            "task": task,
            "model": model,
            "data": {
                "train_dir": f"{root}/train",
                "val_dir": f"{root}/val",
                "image_size": image_size,
                "num_workers": 0,
                **data_extra,
            },
            "training": {"batch_size": 2, "monitor": "val_loss", "mode": "min",
                         "steps_per_epoch": 2, "num_epochs": 1, "output_dir": str(root / "runs")},
            "optimizer": {"name": "adamw", "lr": 1e-3, "weight_decay": 1e-4},
            "scheduler": {"name": "cosine", "t_max": 1, "eta_min": 1e-6},
        }
    )


def _make_pair_dirs(root: Path, sub: str, size: int, n: int = 4):
    for split in ("train", "val"):
        d = root / split / sub
        d.mkdir(parents=True)
        for i in range(n):
            _img(d / f"{i}.png", size)


def _make_seg_dirs(root: Path, size: int, n: int = 4):
    for split in ("train", "val"):
        (root / split / "images").mkdir(parents=True)
        (root / split / "masks").mkdir(parents=True)
        for i in range(n):
            _img(root / split / "images" / f"{i}.png", size)
            _mask(root / split / "masks" / f"{i}.png", size)


def _run(cfg, TrainerCls, expect_x, expect_y):
    dp = DataPipeline(cfg)
    train_ds, val_ds = dp.build_datasets()
    x, y = train_ds[0]
    assert isinstance(x, torch.Tensor) and x.dtype == torch.float32
    assert tuple(x.shape) == expect_x and tuple(y.shape) == expect_y
    assert 0.0 <= float(x.min()) and float(x.max()) <= 1.0001
    tl = create_dataloader(train_ds, batch_size=2, num_workers=0, shuffle=True, drop_last=True)
    vl = create_dataloader(val_ds, batch_size=2, num_workers=0, shuffle=False, drop_last=False)
    m = cfg.model
    net = ModelRegistry.create(m["name"], **{k: v for k, v in m.items() if k != "name"})
    opt = torch.optim.AdamW(net.parameters(), lr=1e-3)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=1)
    tr = TrainerCls(model=net, optimizer=opt, scheduler=sched, train_loader=tl, val_loader=vl,
                    device="cpu", config=OmegaConf.to_container(cfg, resolve=True))
    tr.fit(1)


def test_real_path_sr(tmp_path):
    root = tmp_path / "superres"
    _make_pair_dirs(root, "HR", 160)
    cfg = _base_cfg("sr", {"name": "plksr", "scale": 2, "width": 16, "num_blocks": 2}, root, 128, scale=2)
    _run(cfg, SRTrainer, (3, 64, 64), (3, 128, 128))


def test_real_path_denoise(tmp_path):
    root = tmp_path / "denoise"
    _make_pair_dirs(root, "clean", 160)
    cfg = _base_cfg("denoise", {"name": "nafnet", "width": 16, "num_blocks": 2}, root, 128, noise_type="gaussian")
    _run(cfg, DenoiseTrainer, (3, 128, 128), (3, 128, 128))


def test_real_path_segment(tmp_path):
    root = tmp_path / "segsubject"
    _make_seg_dirs(root, 256)
    cfg = _base_cfg("segment", {"name": "u2net", "num_classes": 1, "base_channels": 8}, root, 256)
    _run(cfg, SegmentationTrainer, (3, 256, 256), (1, 256, 256))
