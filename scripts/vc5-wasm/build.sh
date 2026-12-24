#!/usr/bin/env bash
# Inner build of the VC-5 decoder. Runs INSIDE the pinned Emscripten image with the repository mounted at the working
# directory (scripts/build-vc5-wasm.sh). Writes src/core/codecs/decode/vendor/vc5/.
# Only vc5_common, vc5_decoder and common are unpacked: nothing from dng_sdk or xmp_core ever reaches the build.
set -euo pipefail

GPR_COMMIT="446c736a38fb14f51343605c0780d347dc602f89"
GPR_SHA256="ddb09f4910f07f43e7d93dbda41d20a6af572be5ac7032052f2fa24b33aeeb0c"

ROOT="$(pwd)"
OUT="$ROOT/src/core/codecs/decode/vendor/vc5"
WORK="/tmp/rona-vc5-build"
rm -rf "$WORK" && mkdir -p "$WORK"
trap 'rm -rf "$WORK"' EXIT

curl -fsSL -o "$WORK/gpr.tar.gz" "https://github.com/gopro/gpr/archive/$GPR_COMMIT.tar.gz"
echo "$GPR_SHA256  $WORK/gpr.tar.gz" | sha256sum -c -
P="gpr-$GPR_COMMIT"
tar -xzf "$WORK/gpr.tar.gz" -C "$WORK" "$P/source/lib/vc5_common" "$P/source/lib/vc5_decoder" "$P/source/lib/common" \
  "$P/LICENSE.txt" "$P/LICENSE-APACHE" "$P/LICENSE-MIT"
cp "$ROOT/scripts/vc5-wasm/rona_vc5.c" "$ROOT/scripts/vc5-wasm/api.js" "$ROOT/scripts/vc5-wasm/pre.js" "$WORK/"

cd "$WORK"
LIB="$P/source/lib"

# Two local patches for untrusted input; the greps fail the build if upstream changes and they no longer apply.
# 1. Refuse oversized dimensions as soon as they are parsed, before anything is allocated for them.
CHECK='rona_width = codec->image_width; rona_height = codec->image_height; if ((uint64_t)rona_width * rona_height > rona_max_pixels) return CODEC_ERROR_IMAGE_DIMENSIONS;'
sed -i "s/codec->channel_\(width\|height\) = value;\r\?$/&\n            $CHECK/" "$LIB/vc5_decoder/decoder.c"
sed -i '0,/#include "headers.h"/s//&\nextern uint64_t rona_max_pixels;\nextern uint32_t rona_width, rona_height;/' "$LIB/vc5_decoder/decoder.c"
test "$(grep -c 'rona_width = codec' "$LIB/vc5_decoder/decoder.c")" = 2
# 2. Upstream reads past the end of the buffer on truncated input; trap instead.
sed -i 's/memcpy(&buffer, (uint8_t \*)stream->location.memory.buffer + stream->byte_count, sizeof(buffer));/if (stream->byte_count + sizeof(buffer) > stream->location.memory.size) abort();\n            &/' \
  "$LIB/vc5_common/stream.c"
sed -i 's/byte = ((uint8_t \*)stream->location.memory.buffer)\[stream->byte_count\];/if (stream->byte_count >= stream->location.memory.size) abort();\n            &/' \
  "$LIB/vc5_common/stream.c"
test "$(grep -c 'abort();' "$LIB/vc5_common/stream.c")" = 2

# assert() stays on (no -DNDEBUG): upstream rejects most malformed bitstreams only that way.
emcc -O3 -msimd128 -DGPR_TIMING=0 rona_vc5.c "$LIB"/vc5_common/*.c "$LIB"/vc5_decoder/*.c "$LIB"/common/private/*.c \
  -I"$LIB/vc5_common" -I"$LIB/vc5_decoder" -I"$LIB/common/public" -I"$LIB/common/private" -o rona-vc5.mjs \
  --pre-js pre.js --post-js api.js -sMODULARIZE=1 -sEXPORT_ES6=1 -sEXPORT_NAME=createRonaVc5 -sENVIRONMENT=web,worker \
  -sALLOW_MEMORY_GROWTH=1 -sMAXIMUM_MEMORY=2GB -sINITIAL_MEMORY=4MB -sSTACK_SIZE=1MB -sFILESYSTEM=0 -sDYNAMIC_EXECUTION=0 \
  -sASSERTIONS=0 -sINCOMING_MODULE_JS_API=locateFile,wasmBinary,printErr \
  -sEXPORTED_RUNTIME_METHODS=HEAPU8,HEAPU16,HEAP32,stackSave,stackRestore \
  -sEXPORTED_FUNCTIONS=_malloc,_sbrk,_vc5_decode

mkdir -p "$OUT"
cp rona-vc5.mjs rona-vc5.wasm "$OUT/"
cp "$P/LICENSE.txt" "$P/LICENSE-APACHE" "$P/LICENSE-MIT" "$OUT/"
echo "built $(wc -c < "$OUT/rona-vc5.wasm") byte wasm into $OUT"
