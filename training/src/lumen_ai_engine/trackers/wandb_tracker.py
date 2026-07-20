"""Weights & Biases experiment tracker (lazy import, no-op if missing)."""
from __future__ import annotations

from typing import Any, Dict, Optional

from lumen_ai_engine.trackers.base import ExperimentTracker
from lumen_ai_engine.utils.logging import get_logger


class WandbTracker(ExperimentTracker):
    """Tracker backed by Weights & Biases.

    ``wandb`` is imported lazily. If it is not installed the tracker degrades
    to a warning-emitting no-op so training never breaks on a missing optional
    dependency.
    """

    def __init__(self, logger: Optional[Any] = None) -> None:
        self.logger = logger or get_logger("lumen.tracker.wandb")
        self.run = None
        self._wandb = None
        self._available = False
        try:
            import wandb  # type: ignore

            self._wandb = wandb
            self._available = True
        except ImportError:
            self.logger.warning("wandb not installed; WandbTracker is a no-op.")

    def init(self, project: str, name: str, config: Dict[str, Any]) -> None:
        if not self._available:
            return
        self.run = self._wandb.init(project=project, name=name, config=config)

    def log_metrics(
        self, metrics: Dict[str, float], step: Optional[int] = None
    ) -> None:
        if self.run is None:
            return
        self.run.log(dict(metrics), step=step)

    def log_params(self, params: Dict[str, Any]) -> None:
        if self.run is None:
            return
        self.run.config.update(dict(params), allow_val_change=True)

    def log_artifact(self, path: str, name: Optional[str] = None) -> None:
        if self.run is None or self._wandb is None:
            return
        artifact = self._wandb.Artifact(name or "model", type="model")
        artifact.add_file(str(path))
        self.run.log_artifact(artifact)

    def finish(self) -> None:
        if self.run is None:
            return
        self.run.finish()
        self.run = None
