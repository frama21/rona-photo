"""Trainer tests: a short config-driven ``fit`` on procedural data.

``BaseTrainer.fit()`` owns the loop; a concrete trainer only supplies
``compute_loss`` / ``compute_metrics``. These tests run a couple of epochs on
procedural data and assert the loop runs, tracks a best metric, writes the best
checkpoint, and that a checkpoint round-trips. They also confirm the loss trends
down over a handful of steps (a smoke-level learnability check).
"""

from __future__ import annotations

import pytest

torch = pytest.importorskip("torch")

from lumen_ai_engine.data.dataloader import create_dataloader
from lumen_ai_engine.datasets import DenoiseDataset, SegmentationDataset
from lumen_ai_engine.models.nafnet import build_nafnet
from lumen_ai_engine.models.u2net import build_u2net
from lumen_ai_engine.trainers import DenoiseTrainer, SegmentationTrainer


def _loaders(dataset, batch_size=2):
    loader = create_dataloader(
        dataset, batch_size=batch_size, num_workers=0, shuffle=False, pin_memory=False
    )
    return loader


def _denoise_trainer(tmp_path, epochs=2, steps=3):
    torch.manual_seed(0)
    ds = DenoiseDataset(root="", image_size=32, length=8)
    loader = _loaders(ds)
    model = build_nafnet(width=8, num_blocks=1)
    optimizer = torch.optim.Adam(model.parameters(), lr=1e-3)
    config = {
        "training": {
            "num_epochs": epochs,
            "steps_per_epoch": steps,
            "monitor": "val_loss",
            "mode": "min",
            "val_interval": 1,
            "log_interval": 0,
            "output_dir": str(tmp_path),
        }
    }
    return DenoiseTrainer(
        model=model,
        optimizer=optimizer,
        scheduler=None,
        train_loader=loader,
        val_loader=loader,
        device=torch.device("cpu"),
        config=config,
    )


def test_denoise_fit_runs_and_saves_best(tmp_path) -> None:
    trainer = _denoise_trainer(tmp_path, epochs=2)
    results = trainer.fit(num_epochs=2)

    assert "val_loss" in results
    assert "val_psnr" in results and "val_ssim" in results
    # fit() saves the best model under checkpoint_best.pth / best.pt.
    assert (tmp_path / "checkpoint_best.pth").exists()
    assert (tmp_path / "best.pt").exists()
    # A best metric was recorded (finite).
    assert trainer.best_metric != float("inf")


def test_denoise_single_step_reduces_loss(tmp_path) -> None:
    """A few optimisation steps on a fixed batch should lower the training loss."""
    trainer = _denoise_trainer(tmp_path, epochs=1, steps=1)
    inputs, targets = next(iter(trainer.train_loader))

    trainer.model.train()
    loss_before = trainer.compute_loss(trainer.model(inputs), targets).item()
    for _ in range(20):
        trainer.optimizer.zero_grad()
        loss = trainer.compute_loss(trainer.model(inputs), targets)
        loss.backward()
        trainer.optimizer.step()
    loss_after = trainer.compute_loss(trainer.model(inputs), targets).item()

    assert loss_after < loss_before


def test_checkpoint_roundtrip(tmp_path) -> None:
    trainer = _denoise_trainer(tmp_path, epochs=1)
    trainer.fit(num_epochs=1)

    ckpt = tmp_path / "checkpoint_best.pth"
    fresh = _denoise_trainer(tmp_path, epochs=1)
    fresh.load_checkpoint(ckpt)

    for a, b in zip(
        trainer.model.state_dict().values(), fresh.model.state_dict().values()
    ):
        assert torch.allclose(a, b)


def test_segmentation_trainer_metrics(tmp_path) -> None:
    torch.manual_seed(0)
    ds = SegmentationDataset(root="", image_size=64, length=4)
    loader = _loaders(ds, batch_size=1)
    model = build_u2net(num_classes=1, base_channels=4)
    optimizer = torch.optim.Adam(model.parameters(), lr=1e-3)
    config = {
        "training": {
            "num_epochs": 1,
            "steps_per_epoch": 2,
            "monitor": "val_iou",
            "mode": "max",
            "val_interval": 1,
            "log_interval": 0,
            "output_dir": str(tmp_path),
        }
    }
    trainer = SegmentationTrainer(
        model=model,
        optimizer=optimizer,
        scheduler=None,
        train_loader=loader,
        val_loader=loader,
        device=torch.device("cpu"),
        config=config,
    )
    results = trainer.fit(num_epochs=1)
    assert "val_iou" in results and "val_pixel_accuracy" in results
    # 'max' monitor starts at -inf and must improve to a finite value.
    assert trainer.best_metric != float("-inf")
