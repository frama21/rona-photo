"""Thin training orchestrator.

``TrainingEngine.run`` wires config -> model / optimizer / scheduler /
dataloaders / trainer, opens the tracker run, and delegates the epoch loop to
``BaseTrainer.fit``. It contains NO training-loop logic of its own.
"""
from __future__ import annotations

import inspect
from pathlib import Path
from typing import Any, Dict, Optional

import torch

from omegaconf import DictConfig, OmegaConf

from lumen_ai_engine.engine.data_pipeline import DataPipeline
from lumen_ai_engine.models.registry import ModelRegistry
from lumen_ai_engine.trackers.base import ExperimentTracker, NoOpTracker
from lumen_ai_engine.utils.errors import ConfigError
from lumen_ai_engine.utils.logging import get_logger

# non-constructor keys that live in the model config block
_MODEL_META_KEYS = {"name", "arch", "tier", "task"}


def _as_dictconfig(config: Any) -> DictConfig:
    if isinstance(config, DictConfig):
        return config
    return OmegaConf.create(config)  # type: ignore[return-value]


class TrainingEngine:
    """Build the training stack from config and hand control to ``fit``."""

    def __init__(
        self,
        config: Any,
        tracker: Optional[ExperimentTracker] = None,
        logger: Optional[Any] = None,
    ) -> None:
        self.config = _as_dictconfig(config)
        self.logger = logger or get_logger("lumen.engine")
        self.tracker = tracker or NoOpTracker(self.logger)

    # -- config helpers ------------------------------------------------------
    def _get(self, key: str, default: Any = None) -> Any:
        return OmegaConf.select(self.config, key, default=default)

    def _resolve_device(self) -> torch.device:
        req = str(self._get("hardware.device", "auto")).lower()
        if req in ("auto", ""):
            return torch.device("cuda" if torch.cuda.is_available() else "cpu")
        if req.startswith("cuda") and not torch.cuda.is_available():
            self.logger.warning("CUDA requested but unavailable; falling back to CPU.")
            return torch.device("cpu")
        return torch.device(req)

    def _resolve_task(self, model_name: str) -> str:
        meta = ModelRegistry.get_metadata(model_name)
        task = meta.get("task") or self._get("task") or self._get("model.task")
        if not task:
            raise ConfigError(f"Could not resolve task for model '{model_name}'.")
        return str(task)

    # -- builders ------------------------------------------------------------
    def _build_model(self) -> torch.nn.Module:
        model_name = self._get("model.name") or self._get("model.arch")
        if not model_name:
            raise ConfigError("config.model.name (or .arch) is required.")
        model_cfg = self._get("model", {})
        container = OmegaConf.to_container(model_cfg, resolve=True) or {}
        kwargs = {k: v for k, v in container.items() if k not in _MODEL_META_KEYS}
        return ModelRegistry.create(str(model_name), **kwargs)

    def _build_optimizer(self, model: torch.nn.Module) -> torch.optim.Optimizer:
        name = str(self._get("optimizer.name", "adamw")).lower()
        lr = float(self._get("optimizer.lr", 1e-3))
        weight_decay = float(self._get("optimizer.weight_decay", 0.0))
        params = model.parameters()
        if name == "adamw":
            return torch.optim.AdamW(params, lr=lr, weight_decay=weight_decay)
        if name == "adam":
            return torch.optim.Adam(params, lr=lr, weight_decay=weight_decay)
        if name == "sgd":
            momentum = float(self._get("optimizer.momentum", 0.9))
            return torch.optim.SGD(
                params, lr=lr, momentum=momentum, weight_decay=weight_decay
            )
        raise ConfigError(f"Unknown optimizer '{name}'.")

    def _build_scheduler(
        self, optimizer: torch.optim.Optimizer, num_epochs: int
    ) -> Optional[Any]:
        name = self._get("scheduler.name", "cosine")
        if name is None:
            return None
        name = str(name).lower()
        if name in ("none", "constant", ""):
            return None
        if name == "cosine":
            t_max = int(self._get("scheduler.t_max", num_epochs))
            eta_min = float(self._get("scheduler.eta_min", 0.0))
            return torch.optim.lr_scheduler.CosineAnnealingLR(
                optimizer, T_max=max(1, t_max), eta_min=eta_min
            )
        if name == "step":
            step_size = int(self._get("scheduler.step_size", 30))
            gamma = float(self._get("scheduler.gamma", 0.1))
            return torch.optim.lr_scheduler.StepLR(
                optimizer, step_size=step_size, gamma=gamma
            )
        raise ConfigError(f"Unknown scheduler '{name}'.")

    def _build_trainer(
        self,
        task: str,
        model: torch.nn.Module,
        optimizer: torch.optim.Optimizer,
        scheduler: Optional[Any],
        train_loader: Any,
        val_loader: Any,
        device: torch.device,
    ) -> Any:
        from lumen_ai_engine.trainers.denoise import DenoiseTrainer
        from lumen_ai_engine.trainers.segmentation import SegmentationTrainer
        from lumen_ai_engine.trainers.super_resolution import SRTrainer

        trainer_cls = {
            "denoise": DenoiseTrainer,
            "sr": SRTrainer,
            "segment": SegmentationTrainer,
        }.get(task)
        if trainer_cls is None:
            raise ConfigError(f"No trainer registered for task '{task}'.")

        config = OmegaConf.to_container(self.config, resolve=True)
        return trainer_cls(
            model=model,
            optimizer=optimizer,
            scheduler=scheduler,
            train_loader=train_loader,
            val_loader=val_loader,
            device=device,
            config=config,
            logger=self.logger,
        )

    def _call_fit(self, trainer: Any, num_epochs: int) -> Any:
        """Call ``trainer.fit``, passing optional kwargs only if supported."""
        # Make the tracker reachable for trainers that log per-step metrics.
        setattr(trainer, "tracker", self.tracker)
        params = inspect.signature(trainer.fit).parameters
        kwargs: Dict[str, Any] = {}
        if "tracker" in params:
            kwargs["tracker"] = self.tracker
        if "checkpoint_dir" in params:
            ckpt_dir = self._get("training.checkpoint_dir", "./checkpoints")
            Path(ckpt_dir).mkdir(parents=True, exist_ok=True)
            kwargs["checkpoint_dir"] = Path(ckpt_dir)
        return trainer.fit(num_epochs, **kwargs)

    # -- entrypoint ----------------------------------------------------------
    def run(self) -> Dict[str, Any]:
        """Build everything and run training via ``BaseTrainer.fit``."""
        device = self._resolve_device()
        model = self._build_model().to(device)
        model_name = str(self._get("model.name") or self._get("model.arch"))
        task = self._resolve_task(model_name)

        num_epochs = int(self._get("training.num_epochs", 1))
        optimizer = self._build_optimizer(model)
        scheduler = self._build_scheduler(optimizer, num_epochs)

        train_loader, val_loader = DataPipeline(
            self.config, logger=self.logger
        ).build_dataloaders()

        trainer = self._build_trainer(
            task, model, optimizer, scheduler, train_loader, val_loader, device
        )

        resume = self._get("training.resume")
        if resume:
            resume_path = Path(str(resume))
            if resume_path.exists():
                trainer.load_checkpoint(resume_path)
                self.logger.info(
                    "Resumed from %s (starting at epoch %d)",
                    resume_path,
                    trainer.current_epoch,
                )
            else:
                self.logger.warning(
                    "training.resume=%s not found; starting fresh.", resume_path
                )

        config_container = OmegaConf.to_container(self.config, resolve=True)
        exp_name = self._get("experiment_name") or self._get(
            "export.deploy_name", model_name
        )
        self.tracker.init(
            project="lumen-ai-engine", name=str(exp_name), config=config_container
        )
        try:
            self.logger.info(
                "Starting training: model=%s task=%s epochs=%d device=%s",
                model_name,
                task,
                num_epochs,
                device,
            )
            result = self._call_fit(trainer, num_epochs)
        finally:
            self.tracker.finish()
        return result if isinstance(result, dict) else {"result": result}
