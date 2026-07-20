"""Resilience helpers: retry with backoff and a guarded training step."""

from __future__ import annotations

import time
from typing import Any, Callable, Optional

import torch

from lumen_ai_engine.utils.logging import get_logger

_logger = get_logger("lumen_ai_engine.error_handling")


def retry_with_backoff(
    fn: Callable[[], Any],
    retries: int = 3,
    base_delay: float = 0.5,
    factor: float = 2.0,
    exceptions: tuple[type[BaseException], ...] = (Exception,),
) -> Any:
    """Call ``fn`` retrying up to ``retries`` times with exponential backoff."""
    delay = base_delay
    last_exc: Optional[BaseException] = None
    for attempt in range(1, retries + 1):
        try:
            return fn()
        except exceptions as exc:  # noqa: PERF203
            last_exc = exc
            _logger.warning("Attempt %d/%d failed: %s", attempt, retries, exc)
            if attempt < retries:
                time.sleep(delay)
                delay *= factor
    assert last_exc is not None
    raise last_exc


def safe_train_step(step_fn: Callable[[], Any]) -> Optional[Any]:
    """Run a training step, skipping (and logging) on CUDA OOM or NaN loss.

    Returns the step result, or ``None`` if the step was skipped.
    """
    try:
        result = step_fn()
    except RuntimeError as exc:
        if "out of memory" in str(exc).lower():
            _logger.warning("Skipping step: CUDA OOM. Clearing cache.")
            if torch.cuda.is_available():
                torch.cuda.empty_cache()
            return None
        raise

    loss = result
    if isinstance(result, dict):
        loss = result.get("loss")
    if isinstance(loss, torch.Tensor) and not torch.isfinite(loss).all():
        _logger.warning("Skipping step: non-finite loss (NaN/Inf).")
        return None
    return result
