#!/usr/bin/env bash
# Builds the streaming JPEG encoder and scanline decoder (libjpeg-turbo → WASM, ADR-0026) in the pinned Emscripten
# image and vendors it into src/core/codecs/encode/vendor/jpeg-turbo/ (the steps are in scripts/jpeg-wasm/build.sh;
# `docker compose --profile development run --rm wasm-jpeg` does the same). Needs Docker. The output is committed.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
docker run --rm --platform linux/amd64 -v "$ROOT:/work" -w /work emscripten/emsdk:3.1.74 bash scripts/jpeg-wasm/build.sh
