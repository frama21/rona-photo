"""Model registry: name -> nn.Module class plus metadata.

All other subtrees depend on this API. Models self-register via the
``@ModelRegistry.register`` decorator when their module is imported.
"""

from __future__ import annotations

from typing import Any, Dict, List, Type

import torch.nn as nn

from lumen_ai_engine.utils.errors import ModelNotFoundError


class ModelRegistry:
    """Central registry mapping model names to classes and metadata."""

    _models: Dict[str, Type[nn.Module]] = {}
    _metadata: Dict[str, Dict[str, Any]] = {}

    @classmethod
    def register(cls, name: str, **metadata: Any):
        """Return a decorator that registers ``model_class`` under ``name``.

        Args:
            name: Unique registry key (e.g. ``'nafnet'``).
            **metadata: Arbitrary metadata (e.g. ``task='denoise'``).

        Returns:
            The class decorator, which stores the class + metadata and
            returns the class unchanged.
        """

        def decorator(model_class: Type[nn.Module]) -> Type[nn.Module]:
            cls._models[name] = model_class
            cls._metadata[name] = dict(metadata)
            return model_class

        return decorator

    @classmethod
    def create(cls, name: str, **kwargs: Any) -> nn.Module:
        """Instantiate a registered model.

        Raises:
            ModelNotFoundError: If ``name`` is not registered.
        """
        if name not in cls._models:
            raise ModelNotFoundError(
                f"Model '{name}' not registered. available={list(cls._models.keys())}"
            )
        return cls._models[name](**kwargs)

    @classmethod
    def get_metadata(cls, name: str) -> Dict[str, Any]:
        """Return a copy of the metadata dict registered for ``name``."""
        if name not in cls._metadata:
            raise ModelNotFoundError(
                f"Model '{name}' not registered. available={list(cls._models.keys())}"
            )
        return dict(cls._metadata[name])

    @classmethod
    def list_models(cls) -> List[str]:
        """Return the list of registered model names."""
        return list(cls._models.keys())
