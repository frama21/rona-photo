# lumen_ai_engine — convenience targets. Run from the training/ directory.
PY ?= python

.PHONY: help setup setup-gpu smoke test \
        train-denoise train-superres-x2 train-superres-x4 \
        train-subject train-background train-sky train-all \
        export-all clean

help:
	@echo "Targets:"
	@echo "  setup         install CPU deps + this package (editable)"
	@echo "  setup-gpu     install CUDA torch + deps (see requirements-gpu.txt)"
	@echo "  smoke         build -> 2-step train -> export -> ORT-validate (offline)"
	@echo "  test          run the unit tests"
	@echo "  train-*       train one model from its config"
	@echo "  train-all     train every model"
	@echo "  export-all    export all six deploy .onnx to ../public/models"
	@echo "  clean         remove runs/ and local exported models"

setup:
	$(PY) -m pip install -r requirements.txt
	$(PY) -m pip install -e .

setup-gpu:
	@echo "Install CUDA torch first, e.g.:"
	@echo "  pip install torch --index-url https://download.pytorch.org/whl/cu124"
	$(PY) -m pip install -r requirements-gpu.txt
	$(PY) -m pip install -e .

smoke:
	$(PY) -m lumen_ai_engine.smoke

test:
	$(PY) -m pytest

train-denoise:
	$(PY) -m lumen_ai_engine.scripts.train -c configs/denoise/mid.yaml

train-superres-x2:
	$(PY) -m lumen_ai_engine.scripts.train -c configs/sr/x2_low.yaml

train-superres-x4:
	$(PY) -m lumen_ai_engine.scripts.train -c configs/sr/x4_mid.yaml

train-subject:
	$(PY) -m lumen_ai_engine.scripts.train -c configs/segmentation/subject.yaml

train-background:
	$(PY) -m lumen_ai_engine.scripts.train -c configs/segmentation/background.yaml

train-sky:
	$(PY) -m lumen_ai_engine.scripts.train -c configs/segmentation/sky.yaml

train-all: train-denoise train-superres-x2 train-superres-x4 \
           train-subject train-background train-sky

export-all:
	$(PY) -m lumen_ai_engine.scripts.export_all --run-dir runs --out-dir ../public/models

clean:
	rm -rf runs
