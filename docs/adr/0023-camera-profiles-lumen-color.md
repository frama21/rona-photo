# ADR-0023 — Camera profiles: "LUMEN Color", "LUMEN Neutral", "Linear"

**Status:** Accepted, amended by ADR-0025 · 2026-09-26 (Batch 3 of the RAW rendering revamp; builds on ADR-0022). The Canon-fitted
values below were replaced by a camera-neutral global standard in ADR-0025.

**Context.** After ADR-0022, RAWs had correct colour and level, but no tone curve: mean ΔE2000 5.6 against the camera
JPEG, and highlights clipped hard (up to 27% of blue pixels). Lightroom solves this with a camera profile (base curve
and look). LUMEN needed one generic profile that works for every camera, with no network or per-camera data.

**Decision.**

- **Profile model.** A profile is static, versioned, bundled data in `core/color/profiles/`:
  - a Hill tone curve `y = white·xᵃ/(xᵃ + pivotᵃ)`, applied per channel in linear Rec.2020;
  - a global saturation;
  - up to two hue sectors (hue rotation and saturation around the grey axis, each with an optional chroma gate);
  - a protected hue range for skin.
- **Math.** One helper, `finishPv2`, is the reference for the CPU, and the GLSL/WGSL `pv2Finish` mirror it. Amount
  blends the profile's encoded output with the profile-less one: 0 gives Linear, 100 the profile as designed, 200
  twice as strong.
- **"LUMEN Color"** (default) is fitted to data. Its curve is a least-squares fit of the median tone response of 101
  Canon 550D CR2 files against their embedded JPEGs: contrast 1.45, pivot 0.3896 (after the +1 EV baseline), white
  1.051, RMS 3.3/255. The look was also tuned on that data:
  - saturation 0.85, because the per-channel curve already adds chroma;
  - foliage greens +30% saturation and −10° hue, since the matrix leaves them dull and cyan;
  - a blue guard (−5°) that only acts on saturated blues, so the blue shadows, which already match the camera, stay
    untouched;
  - skin (35° ± 15°) excluded from the sectors.
- **Other profiles.** "LUMEN Neutral" keeps the same midtone level with a flatter curve (contrast 1.2) and saturation
  0.8. "Linear" has no curve and no look.
- **Placement.** The profile runs in the ADJUST prologue, after white balance and exposure and before the sRGB
  encode. The existing tone, colour and grading sliders therefore act on top of the profile. Moving those sliders
  into the linear domain is Batch 4.
- **Where it is stored.** `EditSettings.cameraProfile {id, amount}`, default LUMEN Color / 100. Undo, presets, Sync,
  Reset and `.lumen.json` carry it for free. It is used only for PV2 RAW sources, and the UI shows it only for them,
  so non-RAW output is unchanged.
- **XMP.** A PV2 RAW writes `crs:CameraProfile` ("LUMEN Color", "LUMEN Neutral", "LUMEN Linear"). On read, "Adobe
  Color", "Adobe Standard" and "Adobe Neutral" map to the closest LUMEN profile.
- **Compatibility.** `cameraProfile` is the first EditSettings field added after v1.3.0. The compat oracle compares
  live and frozen hydrates without the listed post-v1.3.0 fields (`tests/compat/additive.ts`). A rollback test proves
  that v1.3.0 ignores the field and hydrates everything else identically. `frozen/` is untouched (ADR-0008 amendment).

**Consequences.**

- Over 101 CR2 files: mean L\* 52.0 vs JPEG 51.2 (ΔL\* +0.9; 93 of 101 files within ±5), chroma 1.02×, ΔE2000 2.8,
  and 0% clipped pixels (the JPEG clips up to 13%).
- WebGL2, WebGPU and the display path agree: WebGPU vs display ΔE 0.07.
- Performance: a slider drag still holds 60 fps (p50 16.7 ms).
- The display bitmap (used by AI, Auto, the CPU fallback and import thumbnails) always uses the default profile at
  Amount 100. A non-default profile shows only in the GPU render until thumbnails regenerate from the pipeline
  (Batch 4).
- Every edited non-RAW photo gets a new render signature, because EditSettings gained a field. Its thumbnail rebuilds
  once, with identical pixels.
- The profile is fitted on one camera model. Other cameras rely on their own matrix; per-camera fits ("Camera
  Matching") are a later phase.
