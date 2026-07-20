"""Base trainer implementing the Template Method training loop.

``BaseTrainer.fit()`` owns the full epoch -> validation -> checkpoint loop.
Concrete trainers only override ``compute_loss`` / ``compute_metrics``.
A ``TrainingEngine``, where present, is a thin wrapper that wires config to
model/optimizer/trainer and calls ``fit()`` -- it holds no loop logic.
"""

from __future__ import annotations

import logging
from abc import ABC, abstractmethod
from itertools import cycle
from pathlib import Path
from typing import Any, Dict, Iterator, Mapping, Optional, Tuple, Union

import torch
from torch import nn
from torch.utils.data import DataLoader


def _as_float(value: Any) -> float:
    """Coerce a tensor / numpy scalar / python number to ``float``."""
    if isinstance(value, torch.Tensor):
        return float(value.detach().mean().item())
    return float(value)


class BaseTrainer(ABC):
    """Base trainer with a config-driven, best-model-tracking training loop."""

    def __init__(
        self,
        model: nn.Module,
        optimizer: torch.optim.Optimizer,
        scheduler: Optional[torch.optim.lr_scheduler._LRScheduler],
        train_loader: DataLoader,
        val_loader: DataLoader,
        device: torch.device,
        config: Mapping[str, Any],
        logger: Optional[logging.Logger] = None,
    ) -> None:
        self.device = device
        self.model = model.to(device)
        self.optimizer = optimizer
        self.scheduler = scheduler
        self.train_loader = train_loader
        self.val_loader = val_loader
        self.config = config
        self.logger = logger or logging.getLogger(__name__)

        self.current_epoch = 0
        self.global_step = 0

        # Config-driven best-model selection. The trainer accepts either the full
        # config (with a nested ``training`` section) or a flat training config.
        tcfg = self._training_config()
        self.monitor: str = tcfg.get("monitor", "val_loss")
        self.monitor_mode: str = tcfg.get("mode") or "min"
        self.best_metric: float = (
            float("inf") if self.monitor_mode == "min" else float("-inf")
        )
        self.early_stop_counter = 0

    # ------------------------------------------------------------------ #
    # Config helpers
    # ------------------------------------------------------------------ #
    def _training_config(self) -> Mapping[str, Any]:
        """Return the training sub-config, or the whole config if it is flat."""
        training = self.config.get("training") if hasattr(self.config, "get") else None
        if isinstance(training, Mapping):
            return training
        return self.config

    def _output_dir(self) -> Path:
        """Resolve (and create) the directory where checkpoints are written."""
        tcfg = self._training_config()
        out = tcfg.get("output_dir") or self.config.get("output_dir") or "."
        path = Path(out)
        path.mkdir(parents=True, exist_ok=True)
        return path

    # ------------------------------------------------------------------ #
    # Abstract, task-specific hooks
    # ------------------------------------------------------------------ #
    @abstractmethod
    def compute_loss(
        self, prediction: torch.Tensor, target: torch.Tensor
    ) -> torch.Tensor:
        """Compute the (differentiable) task-specific loss."""
        raise NotImplementedError

    @abstractmethod
    def compute_metrics(
        self, prediction: torch.Tensor, target: torch.Tensor
    ) -> Dict[str, float]:
        """Compute task-specific validation metrics."""
        raise NotImplementedError

    # ------------------------------------------------------------------ #
    # Training / validation
    # ------------------------------------------------------------------ #
    def _batch_iter(self) -> Tuple[Iterator, int]:
        """Yield an iterator over training batches and the step count.

        When ``training.steps_per_epoch`` is set the loader is cycled so that
        exactly that many optimisation steps run (useful for tiny / procedural
        datasets and smoke tests).
        """
        tcfg = self._training_config()
        steps = tcfg.get("steps_per_epoch")
        if steps:
            return cycle(self.train_loader), int(steps)
        return iter(self.train_loader), len(self.train_loader)

    def train_epoch(self) -> Dict[str, float]:
        """Run one training epoch and return the average loss."""
        self.model.train()
        total_loss = 0.0
        num_batches = 0
        log_interval = int(self._training_config().get("log_interval", 100))

        batch_iter, num_steps = self._batch_iter()
        for batch_idx in range(num_steps):
            inputs, targets = next(batch_iter)
            inputs = inputs.to(self.device)
            targets = targets.to(self.device)

            self.optimizer.zero_grad(set_to_none=True)
            predictions = self.model(inputs)
            loss = self.compute_loss(predictions, targets)
            loss.backward()
            self.optimizer.step()

            total_loss += loss.item()
            num_batches += 1
            self.global_step += 1

            if log_interval and batch_idx % log_interval == 0:
                self.logger.info(
                    "Epoch %d | Batch %d/%d | Loss: %.4f",
                    self.current_epoch,
                    batch_idx,
                    num_steps,
                    loss.item(),
                )

        avg_loss = total_loss / max(num_batches, 1)
        return {"train_loss": avg_loss}

    @torch.no_grad()
    def validate(self) -> Dict[str, float]:
        """Run validation over the whole val loader and aggregate metrics."""
        self.model.eval()
        total_loss = 0.0
        num_batches = 0
        all_metrics: Dict[str, list] = {}

        for inputs, targets in self.val_loader:
            inputs = inputs.to(self.device)
            targets = targets.to(self.device)

            predictions = self.model(inputs)
            loss = self.compute_loss(predictions, targets)
            metrics = self.compute_metrics(predictions, targets)

            total_loss += loss.item()
            num_batches += 1
            for key, value in metrics.items():
                all_metrics.setdefault(key, []).append(_as_float(value))

        results: Dict[str, float] = {"val_loss": total_loss / max(num_batches, 1)}
        for key, values in all_metrics.items():
            results[f"val_{key}"] = sum(values) / max(len(values), 1)
        return results

    # ------------------------------------------------------------------ #
    # Checkpointing
    # ------------------------------------------------------------------ #
    def save_checkpoint(self, path: Union[str, Path], is_best: bool = False) -> None:
        """Save a checkpoint. When ``is_best`` also write ``checkpoint_best.pth``."""
        path = Path(path)
        path.parent.mkdir(parents=True, exist_ok=True)
        checkpoint = {
            "epoch": self.current_epoch,
            "global_step": self.global_step,
            "model_state_dict": self.model.state_dict(),
            "optimizer_state_dict": self.optimizer.state_dict(),
            "scheduler_state_dict": (
                self.scheduler.state_dict() if self.scheduler is not None else None
            ),
            "best_metric": self.best_metric,
            "monitor": self.monitor,
            "config": dict(self.config) if hasattr(self.config, "keys") else self.config,
        }
        torch.save(checkpoint, path)
        if is_best:
            torch.save(checkpoint, path.with_name("checkpoint_best.pth"))
            torch.save(checkpoint, path.with_name("best.pt"))

    def load_checkpoint(self, path: Union[str, Path]) -> None:
        """Restore model / optimizer / scheduler state from a checkpoint."""
        checkpoint = torch.load(Path(path), map_location=self.device)
        self.model.load_state_dict(checkpoint["model_state_dict"])
        if checkpoint.get("optimizer_state_dict") is not None:
            self.optimizer.load_state_dict(checkpoint["optimizer_state_dict"])
        if self.scheduler is not None and checkpoint.get("scheduler_state_dict"):
            self.scheduler.load_state_dict(checkpoint["scheduler_state_dict"])
        self.current_epoch = checkpoint.get("epoch", 0)
        self.global_step = checkpoint.get("global_step", 0)
        self.best_metric = checkpoint.get("best_metric", self.best_metric)

    # ------------------------------------------------------------------ #
    # Loop
    # ------------------------------------------------------------------ #
    def _is_improvement(self, current: float) -> bool:
        """Whether ``current`` beats the best-so-far under the monitor mode."""
        if self.monitor_mode == "min":
            return current < self.best_metric
        return current > self.best_metric

    def fit(self, num_epochs: int) -> Dict[str, float]:
        """Run the full training loop; return the final validation results."""
        tcfg = self._training_config()
        out_dir = self._output_dir()
        val_interval = int(tcfg.get("val_interval", 1))
        save_interval = int(tcfg.get("save_interval", 1))
        patience = int(tcfg.get("early_stop_patience", 0))
        last_path = out_dir / "checkpoint_last.pth"

        last_results: Dict[str, float] = {}
        for epoch in range(self.current_epoch, num_epochs):
            self.current_epoch = epoch

            train_results = self.train_epoch()
            last_results = dict(train_results)

            if val_interval and epoch % val_interval == 0:
                val_results = self.validate()
                last_results.update(val_results)

                default = (
                    float("inf") if self.monitor_mode == "min" else float("-inf")
                )
                current_metric = val_results.get(self.monitor, default)
                is_best = self._is_improvement(current_metric)
                if is_best:
                    self.best_metric = current_metric
                    self.early_stop_counter = 0
                else:
                    self.early_stop_counter += 1

                self.save_checkpoint(last_path, is_best=is_best)
                self.logger.info("Epoch %d: %s", epoch, val_results)
            elif save_interval and epoch % save_interval == 0:
                self.save_checkpoint(last_path)

            if self.scheduler is not None:
                self.scheduler.step()

            if patience and self.early_stop_counter >= patience:
                self.logger.info("Early stopping at epoch %d", epoch)
                break

        return last_results
