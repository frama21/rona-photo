# ADR-0022 — RAW Process Version 2: a linear, scene-referred RAW pipeline

**Status:** Accepted · 2026-09-26 (Batch 2 of the RAW rendering revamp; the camera profile follows in Batch 3)

**Context.** RAW files opened dark, flat and bluish. Measured over 101 Canon EOS 550D CR2 files against each file's
embedded camera JPEG: mean L\* 32.4 vs 51.2, a gap of 1.13 EV, ΔE2000 16.1. The cause was the decode, not the
renderer (WebGL2, WebGPU and CPU all reproduced the decoder output within ΔE 1.5). LibRaw ran with its defaults: 8-bit sRGB
output, the BT.709 curve and auto-brightening, and no scene-referred exposure or tone curve. White balance and the camera
matrix were already correct. libraw-wasm 1.6 ignores `gamm`, so LibRaw cannot be asked for linear output.

**Decision.**

- **Decode.** LibRaw runs with `outputColor 0` (camera RGB), 16 bits, as-shot white balance and `noAutoBright`. We undo
  its BT.709 curve (a port of dcraw's `gamma_curve`) and read the camera colour data from `metadata(true).color_data`:
  `rgb_cam`, `cam_mul`, `cam_xyz` and the DNG baseline exposure. All of it is sanitised; missing or broken data falls
  back to an identity matrix, 5500 K and a neutral baseline, and never throws.
- **Data.** Develop works on a `LinearImage`: RGBA half floats, downscaled to the preview size by an area average in
  linear light. It is cached in OPFS as `<id>-pv2.lin`, next to a display JPEG `<id>-pv2.jpg`. Export decodes at full
  resolution. 8-bit consumers (AI masks, Auto, geometry, thumbnails, the CPU fallback) get the as-shot display
  rendering.
- **Render.** The source is uploaded as RGBA16F / `rgba16float`. The ADJUST pass gains a prologue:
  1. camera RGB → linear Rec.2020, using the matrix;
  2. the white-balance delta and exposure plus the baseline (per camera maker; neutral 0 EV globally, ADR-0025), both in linear light;
  3. Rec.2020 → linear sRGB with soft gamut compression (negatives are pulled toward luminance, not clipped);
  4. the pass's single sRGB encode.
     Without float render targets on WebGL2, the source falls back to its display rendering. Retouch spots are baked in
     float (`applyRetouchLinear`).
- **White balance.** Temp 5500 / Tint 0 now means "As Shot" for PV2. LibRaw applies the as-shot multipliers, so the
  existing relative gains act as a delta in linear light. The panel shows the real Kelvin: the as-shot CCT (McCamy),
  shifted by the slider's mired delta. The tint shown is the as-shot Duv-based tint plus the slider value. Presets, Sync
  and Reset keep their meaning across photos.
- **Schema.** `ImageRecord.processVersion?: 2` and `asShot?: {kelvin, tint}` are additive (ADR-0008). A load guard drops
  malformed values. Every camera RAW is migrated to PV2 on load: it is the only RAW pipeline, and the pre-PV2
  `-demosaic.jpg` preview is no longer read, so each RAW re-renders once. Non-RAW records are untouched and their
  render signature is unchanged.
- **XMP.** A PV2 RAW writes the absolute `crs:Temperature`/`crs:Tint`, plus `crs:WhiteBalance` ("As Shot" or "Custom")
  and `crs:ProcessVersion="11.0"`, the Lightroom process whose `*2012` keys LUMEN already maps. LUMEN's own process
  version stays on the record. Reading a sidecar converts back.

**Consequences.**

- Non-RAW output is bit-identical: the golden suite passes with unchanged references on both backends.
- Over the same 101 CR2: mean L\* 48.6 vs 51.2 (EV gap 0.19), ΔE2000 5.6, neutral a\*/b\* ≈ 0. Highlights clip more
  (up to ~8% of blue pixels) until the profile's shoulder lands (Batch 3); highlight reconstruction is Batch 4.
- Cost:
  - cold Develop open +6% (2.41 s);
  - opening from the OPFS linear cache ≈ 0.2 s;
  - import decode +11% per file;
  - cache size ~20 MB of linear data per opened RAW at 1920 px;
  - the renderer and shader files stay within their size-waiver line counts (ADR-0016).
- The working space after the prologue is still display-referred sRGB for the existing tone and colour controls. Moving
  those controls into the linear domain is Batch 4.
