"""Dataset factory mirroring :class:`ModelRegistry`.

Datasets self-register via the :meth:`DatasetFactory.register` decorator and
are instantiated by name with :meth:`DatasetFactory.create`.
"""

from __future__ import annotations

from typing import Callable, Dict, List, Type

from torch.utils.data import Dataset

try:  # utils subtree may be built by another agent; stay importable regardless.
    from lumen_ai_engine.utils.errors import DatasetNotFoundError
except Exception:  # pragma: no cover - fallback if utils.errors is unavailable.
    class DatasetNotFoundError(Exception):  # type: ignore[no-redef]
        """Raised when an unregistered dataset name is requested."""


class DatasetFactory:
    """Registry/factory for :class:`torch.utils.data.Dataset` subclasses."""

    _datasets: Dict[str, Type[Dataset]] = {}

    @classmethod
    def register(cls, name: str) -> Callable[[Type[Dataset]], Type[Dataset]]:
        """Return a decorator that registers ``dataset_class`` under ``name``."""

        def decorator(dataset_class: Type[Dataset]) -> Type[Dataset]:
            cls._datasets[name] = dataset_class
            return dataset_class

        return decorator

    @classmethod
    def create(cls, name: str, **kwargs) -> Dataset:
        """Instantiate the dataset registered under ``name``."""
        if name not in cls._datasets:
            raise DatasetNotFoundError(
                f"Dataset '{name}' not registered; "
                f"available={list(cls._datasets)}"
            )
        return cls._datasets[name](**kwargs)

    @classmethod
    def list_datasets(cls) -> List[str]:
        """Return the list of registered dataset names."""
        return list(cls._datasets)
