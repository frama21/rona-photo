"""Dataset subtree: factory + task datasets with offline procedural fallback.

Importing this package runs each dataset module so their
``@DatasetFactory.register`` decorators execute and the factory is populated.
"""

from lumen_ai_engine.datasets.factory import DatasetFactory
from lumen_ai_engine.datasets.denoise import DenoiseDataset
from lumen_ai_engine.datasets.super_resolution import SuperResolutionDataset
from lumen_ai_engine.datasets.segmentation import SegmentationDataset
from lumen_ai_engine.datasets.sidd_raw import SIDDRawDataset

__all__ = [
    "DatasetFactory",
    "DenoiseDataset",
    "SuperResolutionDataset",
    "SegmentationDataset",
    "SIDDRawDataset",
]
