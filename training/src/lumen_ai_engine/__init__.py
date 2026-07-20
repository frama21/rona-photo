"""lumen_ai_engine: PyTorch -> ONNX training framework for ONNX Runtime Web.

Trains tiny denoise (NAFNet), super-resolution (PLKSR) and segmentation
(U2Net) models and exports them to ONNX for in-browser inference via
ONNX Runtime Web (WebGPU + wasm execution providers).
"""

from __future__ import annotations

__version__ = "0.3.0"

__all__ = ["__version__"]
