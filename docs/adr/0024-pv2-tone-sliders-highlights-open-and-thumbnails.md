# ADR-0024 — PV2 tone sliders, highlights, open transition and thumbnails

**Status:** Accepted · 2026-09-26 (Batch 4 of the RAW rendering revamp; builds on ADR-0022 and ADR-0023)

**Context.** After ADR-0023, a RAW looked right when opened. But the Light sliders still acted on the
display-referred result, after the profile had already compressed the highlights, so Highlights could not recover
anything above white. A RAW still opened on a spinner for about 2 s. Library thumbnails of edited RAWs were rendered
from an 8-bit preview. Import had become slower.

**Decision.**

- **Highlight reconstruction: keep LibRaw's clip mode (`highlight` 0).** We measured it on the files with the largest
  clipped areas:
  - clip + the profile's shoulder gives highlight areas (JPEG L\* > 80) within ΔE 1.5–2.1 of the camera JPEG, with the
    same chroma and no magenta;
  - mode 1 (unclip) leaves a magenta/blue cast;
  - mode 2 (blend) renormalises white and darkens the whole photo by 8–13 L\*;
  - mode 5 (rebuild) is 2.5× slower and still bluish.

  A channel-ratio reconstruction of our own is not worth its cost on this evidence.

- **Tone sliders in linear light.** For a PV2 source, Highlights, Shadows, Whites, Blacks and Contrast move into the
  linear prologue, before the profile. Each one becomes an exposure gain driven by a luminance mask, measured in EV
  around middle grey:
  - Highlights ±1.5 EV over −0.5…+2.5 EV;
  - Shadows ±1.5 EV over −4.5…−0.5 EV;
  - Whites ±1 EV over +1…+3.5 EV;
  - Blacks ±1 EV over −7.5…−3.5 EV;
  - Contrast 0.35 EV per EV away from grey.

  The gain scales R, G and B together, so hue and saturation ratios are kept. At 0 the result is exactly the profile
  output. The display-referred copies of these sliders are zeroed for PV2, so nothing is applied twice. Exposure was
  already true stops in linear light. The mask thresholds live in `core/color/constants/pv2-tone.constant.ts` and are
  interpolated into both shaders; the CPU reference is `pv2ToneEv`.

- **Open transition.** Develop immediately shows the photo's own large Library thumbnail, then fades it out once the
  GPU source is ready. The fade lasts `--dur-slow`, is skipped under reduced motion, and the layer is absolutely
  positioned, so nothing shifts. We use the Library thumbnail rather than the camera's embedded JPEG: for a PV2 RAW the
  thumbnail is already a PV2 rendering, so the handover has no colour jump.
- **Thumbnails.** Thumbnails of a PV2 RAW regenerate from the cached linear source through the GPU renderer, using
  the same `renderSignature` staleness as before, so Library matches Develop.
- **Display rendering.** The as-shot display bitmap goes through one shared offscreen GPU renderer
  (`renderDisplayBitmap`). The CPU `linearToDisplayRgba`, now lookup-table based, is the fallback.
- **Import.** Import area-averages the half-size decode to the preview resolution before rendering. The LibRaw queue
  is released as soon as the pixels are copied out.

**Consequences.**

- Opening a photo: the placeholder appears in about 50 ms, and the full render arrives in about 1.94 s (Batch 1:
  2.27 s).
- Import of 101 CR2 on a clean origin takes 87.7 s against 69.7 s in Batch 1 (+26%). The cost is the 16-bit
  camera-space decode and the linear build that PV2 needs (about 0.73 s per file against 0.54 s); the JavaScript part
  is already small.
- Library thumbnails of opened RAWs match Develop within ΔE 1.2–1.4, which is JPEG compression.
- Export matches the screen: an sRGB JPEG is ΔE 1.4 from the canvas, and an sRGB 16-bit TIFF is ΔE 0.4 from the JPEG.
- The mask sliders (local adjustments) stay display-referred.
