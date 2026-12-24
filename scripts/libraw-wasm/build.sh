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
cp "$ROOT/scripts/libraw-wasm/libraw_wrapper.cpp" "$ROOT/scripts/libraw-wasm/"rona_*.h "$WORK/src/"

cd "$WORK/src"
# Flags added to upstream's: USE_X3FTOOLS compiles the Sigma .x3f (Foveon) support, off by default in LibRaw;
# -fexceptions keeps LibRaw's own catch blocks, so a bad file returns an error code instead of throwing through them.
sed -i -E '/^[[:space:]]*C(XX)?FLAGS="/s/-DUSE_JPEG8 /&-DUSE_X3FTOOLS -fexceptions /' compileLibraw.sh
[ "$(grep -c -- '-DUSE_X3FTOOLS -fexceptions' compileLibraw.sh)" = 2 ] || { echo "CFLAGS/CXXFLAGS not patched" >&2; exit 1; }
# LibRaw 0.22.1 bug on 32-bit builds: the unsigned strbuflen(make) - 63 seeks 4 GB ahead in Canon CRW files, so the
# camera model (and with it the colour matrix and the CYGM filter) is never read.
FIX='s/strbuflen(make) - 63/(int)strbuflen(make) - 63/'
CIFF="LibRawSource/src/metadata/ciff.cpp"
sed -i "/git clone --branch 0.22.1 /a sed -i '$FIX' $CIFF && grep -q '(int)strbuflen(make) - 63' $CIFF" compileLibraw.sh
grep -q '(int)strbuflen(make) - 63' compileLibraw.sh || { echo "CRW fix not inserted" >&2; exit 1; }
# Sigma TRUE files code their three colour planes separately: decode them on the wrapper's threads (rona_threads.h).
cat >x3f-threads.sed <<'SED'
/^static void true_decode(/i\
extern "C" void rona_parallel(int items, void (*fn)(void *, int), void *data);\
static void rona_plane(void *data, int color) { true_decode_one_color((x3f_image_data_t *)data, color); }
/^static void true_decode(/,/^}/ {
/for (color = 0; color < 3; color++)/,/^  }/c\
  rona_parallel(3, rona_plane, ID);
}
SED
X3F="LibRawSource/src/x3f/x3f_utils_patched.cpp"
sed -i "/git clone --branch 0.22.1 /a sed -i -f x3f-threads.sed $X3F && grep -q 'rona_parallel(3, rona_plane' $X3F" compileLibraw.sh
grep -q 'x3f-threads.sed' compileLibraw.sh || { echo "X3F patch not inserted" >&2; exit 1; }
# The decoder's worker loads the threads before a call that uses them: a thread started while C++ runs needs its
# Web Worker loaded already.
sed -i 's/^\(\s*\)const out = raw\[fn\](...args);/\1const loading = raw.loadThreads(fn, args[0]);\n\1if (loading) raw.addThreads(await loading);\n&/' worker.js
grep -q 'raw.loadThreads(fn, args\[0\])' worker.js || { echo "worker.js not patched" >&2; exit 1; }
# The AHD tile helpers are declared in LibRaw's internal header.
sed -i 's|-I./includes \\$|-I./includes -I./LibRawSource \\|' compileLibraw.sh
grep -q -- '-I./LibRawSource' compileLibraw.sh || { echo "include path not added" >&2; exit 1; }
npm install --no-save --silent esbuild@0.28.1 >/dev/null
rm -rf dist # upstream commits a prebuilt dist: a failed build must not ship it
FORCE_LIBS=1 bash compileLibraw.sh 2>&1 | grep -E '==>|Build' || true
test -f dist/libraw.wasm

mkdir -p "$OUT"
cp dist/index.js dist/worker.js dist/libraw.js dist/libraw.wasm "$OUT/"
# The .map files are not vendored; a dangling sourceMappingURL makes `bun run dev` log a "Failed to load source map" error.
sed -i '/^\/\/# sourceMappingURL=/d' "$OUT/index.js" "$OUT/worker.js" "$OUT/libraw.js"
cp LibRawSource/LICENSE.LGPL "$OUT/LICENSE.LibRaw-LGPL"
cp LibRawSource/COPYRIGHT "$OUT/COPYRIGHT.LibRaw"
# The X3F code carries its own BSD licence, which binary distributions must reproduce.
sed -n '/^BSD-style License/,/SUCH DAMAGE/p' LibRawSource/src/x3f/x3f_utils_patched.cpp >"$OUT/LICENSE.X3F-BSD"
grep -q 'Roland Karlsson' "$OUT/LICENSE.X3F-BSD"
echo "built $(wc -c < "$OUT/libraw.wasm") byte wasm into $OUT"
