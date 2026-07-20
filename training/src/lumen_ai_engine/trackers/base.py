"""Experiment tracking abstractions (Adapter pattern)."""
from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any, Dict, Optional

from lumen_ai_engine.utils.logging import get_logger


class ExperimentTracker(ABC):
    """Base interface for experiment trackers."""

    @abstractmethod
    def init(self, project: str, name: str, config: Dict[str, Any]) -> None:
        """Initialize a tracking session."""

    @abstractmethod
    def log_metrics(
        self, metrics: Dict[str, float], step: Optional[int] = None
    ) -> None:
        """Log a dict of scalar metrics for a given step."""

    @abstractmethod
    def log_params(self, params: Dict[str, Any]) -> None:
        """Log hyperparameters."""

    @abstractmethod
    def log_artifact(self, path: str, name: Optional[str] = None) -> None:
        """Log an artifact file (e.g. checkpoint or ONNX model)."""

    @abstractmethod
    def finish(self) -> None:
        """End the tracking session."""


class NoOpTracker(ExperimentTracker):
    """Default tracker that logs everything to the console logger.

    Used when no real backend (wandb/mlflow) is configured. It never fails
    and has no external dependencies, so it is safe for offline smoke runs.
    """

    def __init__(self, logger: Optional[Any] = None) -> None:
        self.logger = logger or get_logger("lumen.tracker")
        self._project: Optional[str] = None
        self._name: Optional[str] = None

    def init(self, project: str, name: str, config: Dict[str, Any]) -> None:
        self._project = project
        self._name = name
        self.logger.info("[tracker] init project=%s name=%s", project, name)

    def log_metrics(
        self, metrics: Dict[str, float], step: Optional[int] = None
    ) -> None:
        payload = " ".join(f"{k}={v:.4f}" for k, v in metrics.items())
        self.logger.info("[tracker] step=%s %s", step, payload)

    def log_params(self, params: Dict[str, Any]) -> None:
        self.logger.info("[tracker] params=%s", params)

    def log_artifact(self, path: str, name: Optional[str] = None) -> None:
        self.logger.info("[tracker] artifact name=%s path=%s", name, path)

    def finish(self) -> None:
        self.logger.info("[tracker] finish project=%s name=%s", self._project, self._name)
