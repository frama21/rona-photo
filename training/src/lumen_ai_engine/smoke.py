"""End-to-end smoke test: build -> 2-step train -> export -> ORT-validate.

For each of the six deploy slots this builds a *tiny* model, trains it for two
optimisation steps on procedural (offline) data, exports it to ONNX via the real
deploy pipeline, then loads the ``.onnx`` in ONNX Runtime and asserts the output
shape matches the frontend contract:

* denoise         [1,3,H,W] -> [1,3,H,W]   (dynamic H/W)
* superres-x2/-x4 [1,3,H,W] -> [1,3,sH,sW] (dynamic H/W)
* segment-*       [1,3,256,256] -> [1,1,256,256] (fixed, sigmoid)

Run with ``python -m lumen_ai_engine.smoke`` or ``make smoke``. It needs no
datasets and no network access.
"""

from __future__ import annotations

import tempfile
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, Optional, Tuple

import numpy as np
import torch

from lumen_ai_engine.data.dataloader import create_dataloader
from lumen_ai_engine.datasets import DatasetFactory
from lumen_ai_engine.exporters.pipeline import export_model_for_slot
from lumen_ai_engine.models import ModelRegistry
from lumen_ai_engine.trainers import DenoiseTrainer, SegmentationTrainer, SRTrainer
from lumen_ai_engine.utils.logging import get_logger
from lumen_ai_engine.utils.seed import seed_everything

logger = get_logger("lumen.smoke")

_TRAINER_BY_TASK = {
    "denoise": DenoiseTrainer,
    "sr": SRTrainer,
    "segment": SegmentationTrainer,
}


@dataclass
class Slot:
    """A single deploy slot's tiny build/train/export/validate spec."""

    deploy_name: str
    arch: str
    task: str
    model_kwargs: Dict[str, Any]
    dataset_name: str
    dataset_kwargs: Dict[str, Any]
    scale: Optional[int]
    # Shape used to re-validate the exported ONNX in onnxruntime.
    validate_input: Tuple[int, int, int, int]
    expected_output: Tuple[int, int, int, int]
    metadata: Dict[str, Any] = field(default_factory=dict)


def _slots() -> list[Slot]:
    """Return the six tiny deploy slots (dynamic image ops + fixed segmentation)."""
    seg_common = dict(
        arch="u2net",
        task="segment",
        model_kwargs={"num_classes": 1, "base_channels": 8},
        dataset_name="segmentation",
        dataset_kwargs={"image_size": 256, "length": 4},
        scale=None,
        validate_input=(1, 3, 256, 256),
        expected_output=(1, 1, 256, 256),
    )
    return [
        Slot(
            deploy_name="denoise",
            arch="nafnet",
            task="denoise",
            model_kwargs={"width": 8, "num_blocks": 1},
            dataset_name="denoise",
            dataset_kwargs={"image_size": 32, "length": 4},
            scale=None,
            validate_input=(1, 3, 96, 96),
            expected_output=(1, 3, 96, 96),
        ),
        Slot(
            deploy_name="superres-x2",
            arch="plksr",
            task="sr",
            model_kwargs={"scale": 2, "width": 8, "num_blocks": 1},
            dataset_name="super_resolution",
            dataset_kwargs={"scale": 2, "image_size": 32, "length": 4},
            scale=2,
            validate_input=(1, 3, 48, 48),
            expected_output=(1, 3, 96, 96),
        ),
        Slot(
            deploy_name="superres-x4",
            arch="plksr",
            task="sr",
            model_kwargs={"scale": 4, "width": 8, "num_blocks": 1},
            dataset_name="super_resolution",
            dataset_kwargs={"scale": 4, "image_size": 32, "length": 4},
            scale=4,
            validate_input=(1, 3, 40, 40),
            expected_output=(1, 3, 160, 160),
        ),
        Slot(deploy_name="segment-subject", **seg_common),
        Slot(deploy_name="segment-background", **seg_common),
        Slot(deploy_name="segment-sky", **seg_common),
    ]


def _train_config(out_dir: Path) -> Dict[str, Any]:
    """A tiny training config that runs exactly two optimisation steps."""
    return {
        "training": {
            "num_epochs": 1,
            "steps_per_epoch": 2,
            "monitor": "val_loss",
            "mode": "min",
            "log_interval": 1,
            "val_interval": 1,
            "save_interval": 1,
            "output_dir": str(out_dir),
        }
    }


def _build_dataloaders(slot: Slot):
    """Create tiny train/val dataloaders from procedural data."""
    dataset = DatasetFactory.create(slot.dataset_name, **slot.dataset_kwargs)
    loader = create_dataloader(
        dataset, batch_size=2, num_workers=0, shuffle=True, drop_last=False, pin_memory=False
    )
    return loader


def _train_two_steps(slot: Slot, model: torch.nn.Module, out_dir: Path) -> None:
    """Run a 2-step training loop on procedural data for ``slot``."""
    device = torch.device("cpu")
    loader = _build_dataloaders(slot)
    optimizer = torch.optim.AdamW(model.parameters(), lr=1e-3)
    trainer_cls = _TRAINER_BY_TASK[slot.task]
    trainer = trainer_cls(
        model=model,
        optimizer=optimizer,
        scheduler=None,
        train_loader=loader,
        val_loader=loader,
        device=device,
        config=_train_config(out_dir),
        logger=logger,
    )
    trainer.fit(num_epochs=1)


def _validate_onnx(path: Path, slot: Slot) -> None:
    """Load the exported ONNX in onnxruntime and assert the deploy shape."""
    import onnxruntime as ort

    session = ort.InferenceSession(str(path), providers=["CPUExecutionProvider"])
    input_name = session.get_inputs()[0].name
    dummy = np.random.rand(*slot.validate_input).astype(np.float32)
    outputs = session.run(None, {input_name: dummy})
    got = tuple(outputs[0].shape)
    assert got == slot.expected_output, (
        f"{slot.deploy_name}: ORT output shape {got} != contract {slot.expected_output}"
    )
    lo, hi = float(outputs[0].min()), float(outputs[0].max())
    assert -1e-3 <= lo and hi <= 1.0 + 1e-3, (
        f"{slot.deploy_name}: output range [{lo:.4f}, {hi:.4f}] escapes [0, 1]"
    )
    logger.info("[ok] %s ONNX validated: %s in [%0.3f, %0.3f]", slot.deploy_name, got, lo, hi)


def run_slot(slot: Slot, out_dir: Path) -> Path:
    """Build -> train 2 steps -> export -> validate a single slot."""
    logger.info("=== slot %s (%s) ===", slot.deploy_name, slot.arch)
    model = ModelRegistry.create(slot.arch, **slot.model_kwargs)
    _train_two_steps(slot, model, out_dir)
    model.eval()
    path = export_model_for_slot(
        model=model,
        deploy_name=slot.deploy_name,
        task=slot.task,
        scale=slot.scale,
        out_dir=out_dir,
        quantize=False,
    )
    assert path.is_file(), f"{slot.deploy_name}: export produced no file at {path}"
    _validate_onnx(path, slot)
    return path


def main() -> int:
    """Run the full smoke pipeline over all six deploy slots."""
    seed_everything(1337)
    with tempfile.TemporaryDirectory(prefix="lumen_smoke_") as tmp:
        out_dir = Path(tmp)
        for slot in _slots():
            run_slot(slot, out_dir / "runs")
    logger.info("SMOKE OK: all six deploy models built, trained, exported and validated.")
    print("SMOKE OK")
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
