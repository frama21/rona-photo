# ADR-0026 — Tiled export pipeline and streaming encoders

**Status:** Accepted · 2026-09-27 (REQ-FTR-004; replaces the whole-frame export path of §6.5)

Extended by ADR-0051 (2026-12-03): Develop reuses this tiling (source cache, `padTile`, halo, tile renderer) to draw full-resolution zoom tiles.

**Context.** Exporting large RAWs crashed on phones and tablets.

- **Android, verified.** `IMG_7572.DNG` (48.8 MP, 8064 × 6048) on a tablet: Chrome grew to ~1.4 GB, then died. WebGPU
  also rejected a 390 MB buffer (48.8 MP × 8 B, RGBA16F), because the device had been requested with the default
  256 MB limits although the adapter offers ~1 GB.
- **iOS, same cause expected.** Safari caps a canvas at 16,777,216 px and a tab at ~1.5 GB. An iPhone's 24/48 MP photo is
  over the first limit on its own.

The export path at the time (mapped for this decision):

1. The export dialog called `exportImages` (modules/export).
2. `resolveExportInputs` decoded the source **on the main thread**:
   - an `ImageBitmap` for 8-bit sources;
   - for RAW, LibRaw's 16-bit output (~290 MB), then a full half-float `LinearImage` (~390 MB), then a full display
     bitmap.
3. `renderExportJob` sent everything to the export worker, or ran `composeExport` **on the main thread** when the probe
   failed.
4. `composeExport` did the whole frame in one go:
   - retouch baked into a full-size copy;
   - a target-sized `OffscreenCanvas` plus the renderer's canvas;
   - a full-size source texture, then 3 ping-pong + 2 coverage full-size RGBA16F targets;
   - a full readback (`snapshot`, or `readFloatRGBA` → `Float32Array` for 16-bit);
   - `getImageData` for colour conversion and TIFF;
   - `convertToBlob` / UTIF;
   - then Exif and ICC spliced in by copying the whole Blob up to three times.
5. `writeExport` downloaded the result or wrote it to the folder.

Peak memory therefore scaled with megapixels: at one point several full-resolution copies were alive at once.

**Decision.** One export pipeline, on every device, whose peak memory depends on tile and band size, not on the photo.
Only its parameters differ per device.

- **Everything heavy runs in the export worker, one photo at a time.** The main thread only gathers the job: the source
  `Blob`, masks, LUT, watermark, metadata and the target. It receives band progress, phase traces and the finished
  `File`. There is no main-thread fallback. A crashed worker fails that photo, and the next photo gets a new worker.
- **Device profile** (`resolveExportProfile`). Inputs: `deviceMemory`, pointer, iOS (by feature), GPU limits and
  worker WebGL2.
  - Constrained: phone/tablet, ≤ 4 GB or unknown memory. 512² tiles, 128-row bands, 150 MB budget.
  - Standard: ≥ 8 GB desktop. 2048² tiles (never above the smallest texture limit), 256-row bands, 512 MB budget.
  - Backends are tried in order: WebGPU → WebGL2 in the worker → CPU.
  - PNG and 16-bit are hidden only on phones/tablets and devices known to have ≤ 4 GB. A desktop browser that hides
    `deviceMemory` (Firefox, Safari) keeps them, just with smaller tiles.
- **Preflight.**
  - Estimates the render phase pessimistically: float targets, source blocks, readback, band and encoder.
  - Estimates the space needed in storage.
  - If over budget, halves the band, then the tile, down to 32 rows / 256². If it still does not fit, the photo fails
    with a translated reason (`memory`, `storage`, `texture`). It never downscales.
  - The 48.8 MP DNG is estimated at ≈ 57 MB on the constrained profile.
- **Source tile cache** (`SourceTileCache`). The decoded source is stored as 1024² blocks, at 8 B/px half-float for RAW
  or 4 B/px RGBA8 otherwise.
  - Storage is one OPFS file per photo under `/.export-tmp/<job>/<image>/`, through a sync access handle. The fallback is
    IndexedDB, then memory only if the cache fits the budget.
  - RAW rows go to half-float strips as they are converted, and LibRaw's buffer is dropped before rendering. Other
    formats are copied from their bitmap through 1024-row strip canvases, which stay under Safari's area limit.
  - The cache is deleted when the photo ends. Startup deletes `/.export-tmp/` and `/.export-out/`, except the outputs
    of a batch that can resume.
- **Retouch is baked into the cache**, one spot at a time and in order, each on the smallest region it reads. The result
  is byte-identical to the full-image bake (unit test).
- **Tiled renderer.** The pass graph and the shaders are the same as for the whole frame. `RenderOptions.tile` places the
  target inside the full frame:
  - Shaders rebuild full-frame uv from the absolute pixel, `(fragCoord + tile origin) / output size`, so geometry,
    masks, vignette and grain are bit-identical per tile. Grain is keyed to the exact absolute pixel.
  - The uploaded source region is mapped in source pixels.
  - The halo is the widest reach of any pass that reads intermediates: blur ≈ 14 px, sharpening radius + 1, plus a
    2 px margin, rounded to even. A per-pass registry makes a test fail when a new pass has no halo entry.
    _Amended 2026-12-03 by ADR-0049:_ blur and sharpening reach are `ceil(reach × max(1, detailScale))` (the detail scale
    is about 3 for a 6000 px export), and the preflight estimate uses that halo.
  - Tiles are padded to an even origin and size, so the half-resolution blur grid matches the whole frame.
  - Each tile's source region comes from mapping its edges (not only its corners) back through the geometry.
  - A tile whose source exceeds the texture limit is split.
  - On context loss, the tile is retried once on a new context, then the next backend takes over for the rest of the
    photo.
  - Frozen globals: every image-wide statistic the graph uses (Auto, dehaze) is already baked into the settings, so all
    tiles share it.
- **Bands.** A band is the full output width × band height. The watermark is drawn in full-image coordinates, so one
  that crosses a band edge is identical on both sides. Colour conversion and then the encoder run per band.
- **Streaming encoders** (`StreamingEncoder` → `ByteSink`).
  - **Sinks:** an OPFS sync handle (downloads/share), the picked folder's `FileSystemWritableFileStream`, or a bounded
    memory sink.
  - **JPEG:** libjpeg-turbo 3.0.4 compiled to WASM (`scripts/build-jpeg-wasm.sh`: pinned emsdk image, SHA-256-checked
    source, `DYNAMIC_EXECUTION=0`, runs under the existing `'wasm-unsafe-eval'` CSP). It uses the scanline API and
    drains its output per call. Quality maps 1:1 onto `jpeg_set_quality` with 4:2:0, like the canvas encoder it
    replaces. Exif goes in APP1 and ICC in APP2 (chunked by `jpeg_write_icc_profile`). The WASM is precached so an
    offline first export works.
  - **TIFF:** little-endian baseline, uncompressed RGB, 8/16-bit, one strip per band. Offsets are written up front, and
    text tags come from our own IFD writer.
  - **PNG** (desktop): `CompressionStream('deflate')` piped chunk by chunk into IDATs, with pHYs, iCCP and eXIf.
- **Delivery.**
  - Desktop keeps its destinations: folder (streamed into the file handle), next to the original, Downloads (from the
    OPFS-backed `File`).
  - Phones and tablets get **Share / Save**. Finished files wait in the export queue sheet, each with its own Share button,
    plus a single "Share next". The flow is `canShare` → `share`, with a download fallback; a cancelled share sheet is
    not an error. Files are deleted once delivered or when the queue is dismissed.
  - While exporting: a screen wake lock, and a sessionStorage checkpoint that offers "Resume" after a reload. A lapsed
    folder permission pauses the batch instead of failing every remaining photo.
- **Instrumentation.**
  - Each photo records `preflight`, `decode`, `cache-write`, `globals`, `render-band n/N`, `encode`, `write`, `deliver`
    and `cleanup`, with duration, estimated live bytes, backend, tile size and error code. Copy diagnostics carries the
    last 20 traces, with no file names.
  - A reload that interrupts an export says so once, with the last phase.
  - WebGPU devices now request the adapter's `maxBufferSize`, `maxStorageBufferBindingSize` and
    `maxTextureDimension2D`, for preview and export. The tiled design still works with the default limits.

**Alternatives considered.**

- **Only raise the WebGPU limits.** This fixes one error but not the cause: many full-resolution copies stay alive,
  WebGL2-only devices (most of the targets) are untouched, and Safari's canvas cap remains.
- **Server-side export.** Rejected: it breaks the zero-egress promise. Nothing leaves the device.
- **A canvas per band plus `toBlob`.** Rejected: the browser's JPEG encoder takes a whole canvas, so it cannot stream,
  and any 48 MP canvas still exceeds iOS's limit.
- **A pure-JS JPEG encoder.** Viable and smaller, but 2–3× slower. libjpeg-turbo was chosen for speed and exact quality
  parity with the canvas encoder (the same library).
- **Optimized Huffman tables (`optimize_coding`).** Rejected: it needs the whole image's coefficients (~145 MB for
  48 MP), which is not streamable. Files are 11–22% larger than the canvas encoder's at the same quality, with identical
  decode error.

**Consequences.**

- **Parity.** The golden suite renders every case, including 6 seam-stress cases, in tiles of 64² and 257² on WebGL2 and
  WebGPU against the whole frame. All 146 comparisons: at most 1 LSB per channel, ΔE2000 = 0 beyond single-LSB
  rounding, mean ΔE ≤ 0.0012. A lone ±1 LSB flip in a dark grey is itself worth up to ΔE 1.25, so the gate is ΔE2000
  max < 1.0 over pixels that differ by more than 1 LSB, plus maxAbs ≤ 2.
- **Measured** (`e2e/perf/export-memory.spec.ts` → `perf/export.json`; Chromium on an Apple-silicon Mac, SwiftShader
  software GL, so GPU-bound times are pessimistic; "CPU ×4" throttles the page, a proxy for low-end phones):
  - **Memory.** A batch of five 48 MP JPEGs on the phone profile peaked at **+33 MB** of renderer resident memory above
    idle (budget 150 MB). It finished 35 MB _below_ the idle baseline, so nothing leaks across photos. Before JPEGs were
    decoded by scanlines, the whole-image `ImageBitmap` alone spiked +200…330 MB at every photo boundary.
  - **Time for one photo** (seconds):

    | Size  | Constrained ×1 | Constrained ×4 | Standard ×1 | Standard ×4 |
    | ----- | -------------- | -------------- | ----------- | ----------- |
    | 12 MP | 9.3            | 9.9            | 3.4         | 3.8         |
    | 24 MP | 12.3           | 12.9           | 5.4         | 6.0         |
    | 48 MP | 17.9           | 20.5           | 9.2         | 10.3        |

    The five-photo 48 MP batch took 68 s (≈ 14 s per photo).
- **Decode.**
  - **JPEG.** Baseline JPEGs that are untagged or sRGB-tagged (Android cameras, most exports) are decoded by
    libjpeg-turbo scanlines straight into the cache. Their decode peak is about one 1024-row strip.
  - **RAW** goes through RONA's own build of libraw-wasm (`scripts/build-libraw-wasm.sh`,
    `scripts/libraw-wasm/libraw_wrapper.cpp`, vendored in `src/core/codecs/decode/vendor/libraw/`).
    - After `dcraw_process()`, the demosaiced image stays inside LibRaw's worker. It leaves in 1024-row strips through a
      row-range port of `copy_mem_image()` (same curve, same flip walk), so the 16-bit output buffer (w × h × 6 B) and
      its JS copy are never built. The input file's heap copy is freed right after `unpack()`.
    - What remains is LibRaw's own working set, the raw mosaic plus the 4 × 16-bit demosaic buffer (≈ w × h × 10 B),
      until its worker is terminated.
    - On a Xiaomi Pad 6 (Chrome 154) exporting the 48.8 MP `IMG_7572.DNG`, the renderer's resident size peaked at
      **+0.96 GB** above idle, down from +1.4 GB (2.0 GB total) with the stock `imageData()`. The file came out
      byte-identical, in 27 s instead of 30 s.
    - Going lower would need LibRaw to demosaic in tiles, which it does not support.
  - **HEIC, TIFF, progressive or CMYK JPEG, and Display P3 JPEGs** (e.g. iPhone "Most Compatible") still decode whole,
    ≈ w × h × 4 B. The P3 case keeps the browser's colour management.
- **Behaviour changes.**
  - TIFF stays sRGB, as the dialog states, and 8-bit TIFF is RGB without the always-opaque alpha.
  - Output sharpening, resize, PPI, colour space, watermark, metadata/GPS privacy and naming are unchanged.
- **CPU fallback** keeps the old CPU path's semantics (crop and core adjustments only), now on tiles.
- **Tests.** Playwright's WebKit runs as a private context without OPFS, so the WebKit mobile flow skips there. It runs in
  full on Chromium and needs a real-iPhone check (manual test plan).
