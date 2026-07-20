"""Custom exception hierarchy for lumen_ai_engine."""

from __future__ import annotations


class LumenError(Exception):
    """Base class for all lumen_ai_engine errors."""


class ModelNotFoundError(LumenError):
    """Raised when a requested model name is not in the registry."""


class DatasetNotFoundError(LumenError):
    """Raised when a requested dataset name is not in the factory."""


class ExportError(LumenError):
    """Raised when ONNX export / validation fails."""


class ConfigError(LumenError):
    """Raised when configuration is missing required keys or invalid."""
