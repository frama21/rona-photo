# lumen_ai_engine — GPU training image.
# Base ships CUDA 12.1 + PyTorch 2.2, so torch is already installed.
FROM pytorch/pytorch:2.2.0-cuda12.1-cudnn8-runtime

ENV PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /workspace

# Install the package (editable) with dev extras. torch is provided by the base
# image, so let the resolver keep it rather than pulling a CPU wheel.
COPY . /workspace
RUN python -m pip install --upgrade pip \
    && python -m pip install -e ".[dev]"

# Default: train from a config. Override the config with `docker run ... -c <cfg>`.
ENTRYPOINT ["python", "-m", "lumen_ai_engine.scripts.train"]
CMD ["--config", "configs/denoise/mid.yaml"]
