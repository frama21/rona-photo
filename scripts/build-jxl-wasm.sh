#!/usr/bin/env bash
# Builds rona-jxl (JPEG XL decoder: jxl-rs → WASM) in the pinned Rust image and vendors it into
# src/core/codecs/decode/vendor/jxl/ (the steps are in scripts/jxl-wasm/build.sh). Needs Docker and network access
# (crates.io, pinned by Cargo.lock). The output is committed.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
IMAGE="rust:1.100-slim-trixie@sha256:bdf548b9314415469f081d13981d641e7720fb716ca288af2006993cdf8fd819"
docker run --rm --platform linux/amd64 --cpus 4 --memory 5g --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -e CARGO_HOME=/tmp/rona-jxl-cargo \
  -v "$ROOT:/work" -w /work "$IMAGE" bash scripts/jxl-wasm/build.sh
