"""Hierarchical config resolution via explicit OmegaConf composition.

Configs use a Hydra-style ``defaults:`` list, but this manager resolves the
composition itself with deterministic ``OmegaConf.merge`` calls rather than
booting a Hydra application. A leaf config's ``defaults`` are loaded and merged
base-first, then the leaf itself is merged on top, then CLI dotlist overrides.
"""
from __future__ import annotations

from pathlib import Path
from typing import Any, Dict, List, Optional, Union

from omegaconf import DictConfig, OmegaConf

from lumen_ai_engine.utils.errors import ConfigError

_REQUIRED_KEYS = ["model", "training", "data"]


class ConfigManager:
    """Load and compose a leaf YAML config with its ``defaults`` and overrides."""

    def __init__(
        self,
        config_path: Union[str, Path],
        overrides: Optional[List[str]] = None,
    ) -> None:
        self.config_path = Path(config_path)
        if not self.config_path.exists():
            raise ConfigError(f"Config file not found: {self.config_path}")

        self._leaf_dir = self.config_path.parent
        self._configs_root = self._find_configs_root(self.config_path)

        config = self._load_recursive(self.config_path)

        if overrides:
            config = OmegaConf.merge(config, OmegaConf.from_dotlist(list(overrides)))

        self.config: DictConfig = config  # type: ignore[assignment]

    # -- composition helpers -------------------------------------------------
    @staticmethod
    def _find_configs_root(leaf_path: Path) -> Path:
        """Nearest ancestor directory named ``configs`` (else the leaf's dir)."""
        parent = leaf_path.parent
        for ancestor in [parent, *parent.parents]:
            if ancestor.name == "configs":
                return ancestor
        return parent

    def _resolve_default(self, entry: Any) -> Path:
        """Resolve one ``defaults`` entry (str or ``{group: option}``) to a file."""
        if isinstance(entry, (dict, DictConfig)):
            items = dict(entry)
            if len(items) != 1:
                raise ConfigError(f"Unsupported defaults entry: {entry!r}")
            group, option = next(iter(items.items()))
            names = [f"{group}/{option}"]
        else:
            names = [str(entry)]

        for name in names:
            for base in (self._configs_root, self._leaf_dir):
                for suffix in (".yaml", ".yml"):
                    candidate = base / f"{name}{suffix}"
                    if candidate.exists():
                        return candidate
        raise ConfigError(
            f"Could not resolve defaults entry {entry!r} under "
            f"{self._configs_root} or {self._leaf_dir}"
        )

    def _load_recursive(self, path: Path) -> DictConfig:
        """Load a config file, resolving and merging its ``defaults`` first."""
        cfg = OmegaConf.load(path)
        if not isinstance(cfg, DictConfig):
            raise ConfigError(f"Config root must be a mapping: {path}")

        defaults = cfg.pop("defaults", None)
        merged: DictConfig = OmegaConf.create({})  # type: ignore[assignment]

        if defaults:
            for entry in defaults:
                if entry in ("_self_", None):
                    # Leaf ordering marker; the leaf is always merged last below.
                    continue
                sub_path = self._resolve_default(entry)
                merged = OmegaConf.merge(merged, self._load_recursive(sub_path))

        return OmegaConf.merge(merged, cfg)  # type: ignore[return-value]

    # -- public API ----------------------------------------------------------
    def get(self, key: str, default: Any = None) -> Any:
        """Read a value by dot-path (e.g. ``training.lr``)."""
        return OmegaConf.select(self.config, key, default=default)

    def validate(self) -> bool:
        """Return True if all required top-level keys are present."""
        return all(self.get(key) is not None for key in _REQUIRED_KEYS)

    def to_container(self) -> Dict[str, Any]:
        """Resolve interpolations and return a plain nested dict."""
        return OmegaConf.to_container(self.config, resolve=True)  # type: ignore[return-value]
