"""LUMEN model architectures and the shared model registry.

Importing this package triggers ``@ModelRegistry.register`` on each
architecture so ``ModelRegistry.create('nafnet' | 'plksr' | 'u2net', ...)``
works after ``import lumen_ai_engine.models``.
"""

from lumen_ai_engine.models.registry import ModelRegistry

# Import architectures for their registration side effects.
from lumen_ai_engine.models import nafnet, plksr, u2net  # noqa: E402,F401
from lumen_ai_engine.models.nafnet import NAFNet, build_nafnet
from lumen_ai_engine.models.plksr import PLKSR, build_plksr
from lumen_ai_engine.models.u2net import U2Net, build_u2net

__all__ = [
    "ModelRegistry",
    "NAFNet",
    "PLKSR",
    "U2Net",
    "build_nafnet",
    "build_plksr",
    "build_u2net",
]
