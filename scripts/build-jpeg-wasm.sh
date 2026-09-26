#!/usr/bin/env bash
# Builds the streaming JPEG encoder and scanline decoder (libjpeg-turbo → WASM) used by the export worker (ADR-0026) and vendors it into
# src/core/codecs/encode/vendor/jpeg-turbo/. Reproducible: pinned Emscripten image and libjpeg-turbo release,
# verified by SHA-256. Needs Docker. Output is committed, so a normal build never runs this.
set -euo pipefail

EMSDK_IMAGE="emscripten/emsdk:3.1.74"
LJT_VERSION="3.0.4"
LJT_SHA256="99130559e7d62e8d695f2c0eaeef912c5828d5b84a0537dcb24c9678c9d5b76b"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/src/core/codecs/encode/vendor/jpeg-turbo"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

curl -fsSL -o "$WORK/ljt.tar.gz" "https://github.com/libjpeg-turbo/libjpeg-turbo/releases/download/$LJT_VERSION/libjpeg-turbo-$LJT_VERSION.tar.gz"
echo "$LJT_SHA256  $WORK/ljt.tar.gz" | shasum -a 256 -c -
tar -xzf "$WORK/ljt.tar.gz" -C "$WORK"
cp "$ROOT/scripts/jpeg-wasm/lumen_jpeg.c" "$WORK/"

docker run --rm --platform linux/amd64 -v "$WORK:/src" -w /src "$EMSDK_IMAGE" bash -euo pipefail -c "
  mkdir -p build && cd build
  emcmake cmake ../libjpeg-turbo-$LJT_VERSION -DENABLE_SHARED=OFF -DWITH_SIMD=OFF -DWITH_TURBOJPEG=OFF \
    -DCMAKE_BUILD_TYPE=Release >/dev/null
  emmake make -j4 jpeg-static >/dev/null
  cd ..
  emcc -O3 lumen_jpeg.c build/libjpeg.a -Ibuild -Ilibjpeg-turbo-$LJT_VERSION -o lumen-jpeg.mjs \
    -sMODULARIZE=1 -sEXPORT_ES6=1 -sEXPORT_NAME=createLumenJpeg -sENVIRONMENT=web,worker \
    -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=4MB -sFILESYSTEM=0 -sDYNAMIC_EXECUTION=0 -sASSERTIONS=0 \
    -sEXPORTED_RUNTIME_METHODS=HEAPU8 -sINCOMING_MODULE_JS_API=locateFile,wasmBinary \
    -sEXPORTED_FUNCTIONS=_enc_alloc,_enc_free,_enc_begin,_enc_marker,_enc_icc,_enc_rows,_enc_finish,_enc_abort,_enc_out_ptr,_enc_out_len,_enc_out_reset,_dec_begin,_dec_width,_dec_height,_dec_icc_size,_dec_rows,_dec_end
"
mkdir -p "$OUT"
cp "$WORK/lumen-jpeg.mjs" "$WORK/lumen-jpeg.wasm" "$OUT/"
cp "$WORK/libjpeg-turbo-$LJT_VERSION/LICENSE.md" "$OUT/LICENSE.md"
echo "built $(wc -c < "$OUT/lumen-jpeg.wasm") byte wasm into $OUT"
