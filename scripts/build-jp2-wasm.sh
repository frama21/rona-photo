#!/usr/bin/env bash
# Builds rona-jp2 (JPEG 2000 decoder: hayro-jpeg2000 → WASM) in the pinned Rust image and vendors it into
# src/core/codecs/decode/vendor/jp2/ (the steps are in scripts/jp2-wasm/build.sh). Needs Docker and network access
# (crates.io, pinned by Cargo.lock). The output is committed.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
IMAGE="rust:1.100-slim-trixie@sha256:bdf548b9314415469f081d13981d641e7720fb716ca288af2006993cdf8fd819"
docker run --rm --platform linux/amd64 --cpus 4 --memory 5g --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -e CARGO_HOME=/tmp/rona-jp2-cargo \
  -v "$ROOT:/work" -w /work "$IMAGE" bash scripts/jp2-wasm/build.sh
