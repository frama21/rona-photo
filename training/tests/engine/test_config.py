"""ConfigManager tests: Hydra-style ``defaults`` composition + validation.

The manager resolves composition itself (no running Hydra app): a leaf's
``defaults: [base]`` is loaded and deep-merged base-first, then the leaf, then
CLI dotlist overrides. Tests build a throwaway ``configs/`` tree in ``tmp_path``
so they do not depend on the shipped leaf configs.
"""

from __future__ import annotations

import textwrap

import pytest

pytest.importorskip("omegaconf")

from lumen_ai_engine.engine.config_manager import ConfigManager
from lumen_ai_engine.utils.errors import ConfigError


def _write_configs(tmp_path):
    """Create a minimal configs/ tree; return the leaf config path."""
    root = tmp_path / "configs"
    (root / "denoise").mkdir(parents=True)
    (root / "base.yaml").write_text(
        textwrap.dedent(
            """
            training:
              num_epochs: 10
              batch_size: 8
              monitor: val_loss
              mode: min
            data:
              root: ""
              image_size: 128
            optimizer:
              name: adamw
              lr: 0.001
            """
        )
    )
    leaf = root / "denoise" / "mobile.yaml"
    leaf.write_text(
        textwrap.dedent(
            """
            defaults: [base]
            model:
              name: nafnet
              width: 32
              num_blocks: 4
            training:
              batch_size: 16
            export:
              deploy_name: denoise
            """
        )
    )
    return leaf


def test_compose_merges_base_and_leaf(tmp_path) -> None:
    leaf = _write_configs(tmp_path)
    cm = ConfigManager(leaf)

    # Inherited from base.
    assert cm.get("training.num_epochs") == 10
    assert cm.get("optimizer.lr") == pytest.approx(0.001)
    # Provided by the leaf.
    assert cm.get("model.name") == "nafnet"
    assert cm.get("export.deploy_name") == "denoise"
    # Leaf overrides base on a shared key.
    assert cm.get("training.batch_size") == 16


def test_validate_requires_model_training_data(tmp_path) -> None:
    leaf = _write_configs(tmp_path)
    assert ConfigManager(leaf).validate() is True


def test_validate_fails_without_required_key(tmp_path) -> None:
    cfg = tmp_path / "solo.yaml"
    cfg.write_text("training:\n  num_epochs: 1\n")  # no model / data
    assert ConfigManager(cfg).validate() is False


def test_cli_dotlist_override(tmp_path) -> None:
    leaf = _write_configs(tmp_path)
    cm = ConfigManager(leaf, overrides=["training.batch_size=64", "model.width=48"])
    assert cm.get("training.batch_size") == 64
    assert cm.get("model.width") == 48


def test_to_container_returns_plain_dict(tmp_path) -> None:
    leaf = _write_configs(tmp_path)
    container = ConfigManager(leaf).to_container()
    assert isinstance(container, dict)
    assert container["model"]["name"] == "nafnet"


def test_missing_config_raises(tmp_path) -> None:
    with pytest.raises(ConfigError):
        ConfigManager(tmp_path / "nope.yaml")


def test_get_default_for_absent_key(tmp_path) -> None:
    leaf = _write_configs(tmp_path)
    assert ConfigManager(leaf).get("nonexistent.key", "fallback") == "fallback"
