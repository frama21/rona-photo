#!/usr/bin/env bash
# Inner build of the streaming JPEG encoder/decoder (libjpeg-turbo → WASM, ADR-0026). Runs INSIDE the pinned Emscripten
# image, with the repository mounted at the working directory: `docker compose --profile development run --rm wasm-jpeg`
# or `scripts/build-jpeg-wasm.sh` from the host. Writes src/core/codecs/encode/vendor/jpeg-turbo/.
set -euo pipefail

LJT_VERSION="3.0.4"
LJT_SHA256="99130559e7d62e8d695f2c0eaeef912c5828d5b84a0537dcb24c9678c9d5b76b"

ROOT="$(pwd)"
OUT="$ROOT/src/core/codecs/encode/vendor/jpeg-turbo"
# A fixed path (not mktemp) so the build is byte-for-byte reproducible: emcc embeds source paths.
WORK="/tmp/lumen-jpeg-build"
rm -rf "$WORK" && mkdir -p "$WORK"
trap 'rm -rf "$WORK"' EXIT

curl -fsSL -o "$WORK/ljt.tar.gz" "https://github.com/libjpeg-turbo/libjpeg-turbo/releases/download/$LJT_VERSION/libjpeg-turbo-$LJT_VERSION.tar.gz"
echo "$LJT_SHA256  $WORK/ljt.tar.gz" | sha256sum -c -
tar -xzf "$WORK/ljt.tar.gz" -C "$WORK"
cp "$ROOT/scripts/jpeg-wasm/lumen_jpeg.c" "$WORK/"

cd "$WORK"
mkdir -p build && cd build
emcmake cmake "../libjpeg-turbo-$LJT_VERSION" -DENABLE_SHARED=OFF -DWITH_SIMD=OFF -DWITH_TURBOJPEG=OFF \
  -DCMAKE_BUILD_TYPE=Release >/dev/null
emmake make -j4 jpeg-static >/dev/null
cd ..
emcc -O3 lumen_jpeg.c build/libjpeg.a -Ibuild "-Ilibjpeg-turbo-$LJT_VERSION" -o lumen-jpeg.mjs \
  -sMODULARIZE=1 -sEXPORT_ES6=1 -sEXPORT_NAME=createLumenJpeg -sENVIRONMENT=web,worker \
  -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=4MB -sFILESYSTEM=0 -sDYNAMIC_EXECUTION=0 -sASSERTIONS=0 \
  -sEXPORTED_RUNTIME_METHODS=HEAPU8 -sINCOMING_MODULE_JS_API=locateFile,wasmBinary \
  -sEXPORTED_FUNCTIONS=_enc_alloc,_enc_free,_enc_begin,_enc_marker,_enc_icc,_enc_rows,_enc_finish,_enc_abort,_enc_out_ptr,_enc_out_len,_enc_out_reset,_dec_begin,_dec_width,_dec_height,_dec_icc_size,_dec_rows,_dec_end

mkdir -p "$OUT"
cp lumen-jpeg.mjs lumen-jpeg.wasm "$OUT/"
cp "libjpeg-turbo-$LJT_VERSION/LICENSE.md" "$OUT/LICENSE.md"
echo "built $(wc -c < "$OUT/lumen-jpeg.wasm") byte wasm into $OUT"
