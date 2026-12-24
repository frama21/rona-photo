#!/usr/bin/env bash
# Builds the VC-5 (GoPro .gpr) decoder (gopro/gpr → WASM) in the pinned Emscripten image and vendors it (the steps are in scripts/vc5-wasm/build.sh).
# Needs Docker. The output is committed.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
docker run --rm --platform linux/amd64 --cpus 4 --memory 5g --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -v "$ROOT:/work" -w /work emscripten/emsdk:5.0.7 bash scripts/vc5-wasm/build.sh
