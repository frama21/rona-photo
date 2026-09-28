#!/usr/bin/env bash
# Builds LUMEN's LibRaw WASM in the pinned Emscripten image and vendors it into src/core/codecs/decode/vendor/libraw/
# (the steps are in scripts/libraw-wasm/build.sh; `docker compose --profile development run --rm wasm-libraw` does the
# same). Needs Docker. The output is committed.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
docker run --rm -v "$ROOT:/work" -w /work emscripten/emsdk:5.0.7 bash scripts/libraw-wasm/build.sh
