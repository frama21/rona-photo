#!/usr/bin/env bash
# Builds LUMEN's LibRaw WASM (libraw-wasm + scripts/libraw-wasm/libraw_wrapper.cpp, which streams the demosaiced image
# in row strips for the tiled export, ADR-0026) and vendors it into src/core/codecs/decode/vendor/libraw/.
# Reproducible: pinned Emscripten image (the version libraw-wasm's own CI uses), pinned upstream commit, LibRaw 0.22.1
# and LCMS 2.19.1 as upstream's compileLibraw.sh pins them. Needs Docker. Output is committed.
set -euo pipefail

EMSDK_IMAGE="emscripten/emsdk:5.0.7"
UPSTREAM="https://github.com/ybouane/LibRaw-Wasm.git"
UPSTREAM_COMMIT="078bdd4"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/src/core/codecs/decode/vendor/libraw"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

git clone -q "$UPSTREAM" "$WORK/src"
git -C "$WORK/src" checkout -q "$UPSTREAM_COMMIT"
cp "$ROOT/scripts/libraw-wasm/libraw_wrapper.cpp" "$WORK/src/libraw_wrapper.cpp"

docker run --rm -v "$WORK/src:/src" -w /src "$EMSDK_IMAGE" bash -euo pipefail -c "
  apt-get update -qq >/dev/null && apt-get install -y -qq autoconf automake libtool pkg-config >/dev/null
  npm install --no-save --silent esbuild@0.28.1 >/dev/null
  FORCE_LIBS=1 bash compileLibraw.sh 2>&1 | grep -E '==>|error|Error|Build' || true
  test -f dist/libraw.wasm
"
mkdir -p "$OUT"
cp "$WORK/src/dist/index.js" "$WORK/src/dist/worker.js" "$WORK/src/dist/libraw.js" "$WORK/src/dist/libraw.wasm" "$OUT/"
cp "$WORK/src/LibRawSource/LICENSE.LGPL" "$OUT/LICENSE.LibRaw-LGPL" 2>/dev/null || true
cp "$WORK/src/LibRawSource/COPYRIGHT" "$OUT/COPYRIGHT.LibRaw" 2>/dev/null || true
echo "built $(wc -c < "$OUT/libraw.wasm") byte wasm into $OUT"
