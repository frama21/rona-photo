"""MLflow experiment tracker (lazy import, no-op if missing)."""
from __future__ import annotations

from typing import Any, Dict, Optional

from lumen_ai_engine.trackers.base import ExperimentTracker
from lumen_ai_engine.utils.logging import get_logger


class MLflowTracker(ExperimentTracker):
    """Tracker backed by MLflow.

    ``mlflow`` is imported lazily. If it is not installed the tracker degrades
    to a warning-emitting no-op.
    """

    def __init__(self, logger: Optional[Any] = None) -> None:
        self.logger = logger or get_logger("lumen.tracker.mlflow")
        self._mlflow = None
        self._active = False
        try:
            import mlflow  # type: ignore

            self._mlflow = mlflow
        except ImportError:
            self.logger.warning("mlflow not installed; MLflowTracker is a no-op.")

    def init(self, project: str, name: str, config: Dict[str, Any]) -> None:
        if self._mlflow is None:
            return
        self._mlflow.set_experiment(project)
        self._mlflow.start_run(run_name=name)
        # MLflow params must be flat scalars; only log top-level scalar values.
        flat = {k: v for k, v in config.items() if isinstance(v, (int, float, str, bool))}
        if flat:
            self._mlflow.log_params(flat)
        self._active = True

    def log_metrics(
        self, metrics: Dict[str, float], step: Optional[int] = None
    ) -> None:
        if not self._active:
            return
        for key, value in metrics.items():
            self._mlflow.log_metric(key, float(value), step=step)

    def log_params(self, params: Dict[str, Any]) -> None:
        if not self._active:
            return
        flat = {k: v for k, v in params.items() if isinstance(v, (int, float, str, bool))}
        if flat:
            self._mlflow.log_params(flat)

    def log_artifact(self, path: str, name: Optional[str] = None) -> None:
        if not self._active:
            return
        self._mlflow.log_artifact(str(path), artifact_path=name)

    def finish(self) -> None:
        if not self._active:
            return
        self._mlflow.end_run()
        self._active = False
