"""Data pipeline: transforms, datasets, and dataloaders from config.

Models train and serve on raw [0,1] RGB (NCHW float32, no mean/std, not
[-1,1]). No ``Normalize`` is ever inserted here; if albumentations is missing
the transform degrades to identity (``None``).
"""
from __future__ import annotations

from typing import Any, Callable, Dict, Optional, Tuple

from omegaconf import DictConfig, OmegaConf

from lumen_ai_engine.data.dataloader import create_dataloader
from lumen_ai_engine.datasets.factory import DatasetFactory
from lumen_ai_engine.utils.logging import get_logger

# task id -> registered dataset name
_TASK_TO_DATASET = {
    "denoise": "denoise",
    "sr": "super_resolution",
    "segment": "segmentation",
}
_DEFAULT_IMAGE_SIZE = {"denoise": 128, "sr": 128, "segment": 256}


def _as_dictconfig(config: Any) -> DictConfig:
    if isinstance(config, DictConfig):
        return config
    return OmegaConf.create(config)  # type: ignore[return-value]


class DataPipeline:
    """Build datasets and dataloaders described by a resolved config."""

    def __init__(self, config: Any, logger: Optional[Any] = None) -> None:
        self.config = _as_dictconfig(config)
        self.logger = logger or get_logger("lumen.data")
        self.task = self._resolve_task()
        self.transform = self.build_transform()

    # -- resolution helpers --------------------------------------------------
    def _get(self, key: str, default: Any = None) -> Any:
        return OmegaConf.select(self.config, key, default=default)

    def _resolve_task(self) -> str:
        """Determine the task id from config or the model registry metadata."""
        task = self._get("task") or self._get("model.task")
        if task:
            return str(task)
        model_name = self._get("model.name") or self._get("model.arch")
        if model_name:
            from lumen_ai_engine.models.registry import ModelRegistry

            meta = ModelRegistry.get_metadata(str(model_name))
            if meta.get("task"):
                return str(meta["task"])
        raise ValueError("Could not resolve task from config (model.name/task).")

    def _dataset_name(self) -> str:
        explicit = self._get("data.name") or self._get("data.dataset")
        if explicit:
            return str(explicit)
        return _TASK_TO_DATASET[self.task]

    def _image_size(self) -> int:
        size = self._get("data.image_size")
        if size is not None:
            return int(size)
        return _DEFAULT_IMAGE_SIZE.get(self.task, 128)

    # -- transforms ----------------------------------------------------------
    def build_transform(self) -> Optional[Callable]:
        """Task-aware GEOMETRIC augmentation only — no Normalize, no ToTensorV2.

        The transform must (a) leave the output as a numpy HWC array in [0,1] (the
        datasets call ``hwc_to_chw01`` / ``from_numpy`` afterwards), and (b) apply
        the SAME spatial transform to the paired target so the pair stays aligned:
        SR's ``hr`` and denoise's ``clean`` are declared as extra image targets;
        segmentation's ``mask`` is a native albumentations target. Identity when
        albumentations is unavailable.
        """
        try:
            import albumentations as A  # type: ignore
        except ImportError:
            self.logger.info("albumentations unavailable; using identity transform.")
            return None

        geometric = [A.HorizontalFlip(p=0.5), A.RandomRotate90(p=0.5)]
        if self.task == "sr":
            # LR and HR differ in size; albumentations shares the spatial params
            # across targets, so the pair stays consistent — disable its equal-size
            # guard (safe here: only size-agnostic flip/rotate).
            return A.Compose(
                geometric, additional_targets={"hr": "image"}, is_check_shapes=False
            )
        if self.task == "denoise":
            return A.Compose(geometric, additional_targets={"clean": "image"})
        # segment: 'mask' is a native target — spatial transforms apply to it too.
        return A.Compose(geometric)

    # -- datasets / loaders --------------------------------------------------
    def _dataset_kwargs(self, split: str) -> Dict[str, Any]:
        image_size = self._image_size()
        root = self._get(f"data.{split}_dir") or self._get("data.root", "./data")
        kwargs: Dict[str, Any] = {
            "root": root,
            "split": split,
            "image_size": image_size,
            "transform": self.transform,
        }

        samples_per_epoch = self._get("data.samples_per_epoch")
        if samples_per_epoch is not None:
            kwargs["samples_per_epoch"] = int(samples_per_epoch)

        if self.task == "sr":
            kwargs["scale"] = int(self._get("model.scale", 2))
            degradation = self._get("data.degradation")
            if degradation is not None:
                kwargs["degradation"] = str(degradation)
        elif self.task == "denoise":
            noise_type = self._get("data.noise_type")
            if noise_type is not None:
                kwargs["noise_type"] = str(noise_type)
            noise_level = self._get("data.noise_level")
            if noise_level is not None:
                kwargs["noise_level"] = tuple(noise_level)
        return kwargs

    def build_datasets(self) -> Tuple[Any, Any]:
        """Create ``(train_ds, val_ds)`` via the DatasetFactory."""
        name = self._dataset_name()
        train_ds = DatasetFactory.create(name, **self._dataset_kwargs("train"))
        val_ds = DatasetFactory.create(name, **self._dataset_kwargs("val"))
        return train_ds, val_ds

    def build_dataloaders(self) -> Tuple[Any, Any]:
        """Create ``(train_loader, val_loader)``."""
        train_ds, val_ds = self.build_datasets()
        batch_size = int(self._get("training.batch_size", 8))
        num_workers = int(self._get("data.num_workers", 0))
        pin_memory = bool(self._get("data.pin_memory", True))

        train_loader = create_dataloader(
            train_ds,
            batch_size=batch_size,
            num_workers=num_workers,
            shuffle=True,
            drop_last=True,
            pin_memory=pin_memory,
        )
        val_loader = create_dataloader(
            val_ds,
            batch_size=batch_size,
            num_workers=num_workers,
            shuffle=False,
            drop_last=False,
            pin_memory=pin_memory,
        )
        return train_loader, val_loader
