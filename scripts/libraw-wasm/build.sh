#!/usr/bin/env bash
# Inner build of RONA's LibRaw WASM (libraw-wasm at a pinned commit + scripts/libraw-wasm/libraw_wrapper.cpp, which
# streams the demosaiced image in row strips for the tiled export, ADR-0026). Runs INSIDE the pinned Emscripten image
# (emsdk 5.0.7, the version libraw-wasm's own CI uses), with the repository mounted at the working directory:
# `docker compose --profile development run --rm wasm-libraw` or `scripts/build-libraw-wasm.sh` from the host.
# LibRaw 0.22.1 and LCMS 2.19.1 are pinned by upstream's compileLibraw.sh. Writes src/core/codecs/decode/vendor/libraw/.
set -euo pipefail

UPSTREAM="https://github.com/ybouane/LibRaw-Wasm.git"
UPSTREAM_COMMIT="078bdd4"

ROOT="$(pwd)"
OUT="$ROOT/src/core/codecs/decode/vendor/libraw"
# A fixed path (not mktemp) so the build is byte-for-byte reproducible: emcc embeds source paths.
WORK="/tmp/rona-libraw-build"
rm -rf "$WORK" && mkdir -p "$WORK"
trap 'rm -rf "$WORK"' EXIT

if ! command -v autoreconf >/dev/null; then
  apt-get update -qq >/dev/null && apt-get install -y -qq autoconf automake libtool pkg-config >/dev/null
fi
git clone -q "$UPSTREAM" "$WORK/src"
git -C "$WORK/src" checkout -q "$UPSTREAM_COMMIT"
cp "$ROOT/scripts/libraw-wasm/libraw_wrapper.cpp" "$WORK/src/libraw_wrapper.cpp"

cd "$WORK/src"
npm install --no-save --silent esbuild@0.28.1 >/dev/null
FORCE_LIBS=1 bash compileLibraw.sh 2>&1 | grep -E '==>|Build' || true
test -f dist/libraw.wasm

mkdir -p "$OUT"
cp dist/index.js dist/worker.js dist/libraw.js dist/libraw.wasm "$OUT/"
# The .map files are not vendored; a dangling sourceMappingURL makes `bun run dev` log a "Failed to load source map" error.
sed -i '/^\/\/# sourceMappingURL=/d' "$OUT/index.js" "$OUT/worker.js" "$OUT/libraw.js"
cp LibRawSource/LICENSE.LGPL "$OUT/LICENSE.LibRaw-LGPL"
cp LibRawSource/COPYRIGHT "$OUT/COPYRIGHT.LibRaw"
echo "built $(wc -c < "$OUT/libraw.wasm") byte wasm into $OUT"
