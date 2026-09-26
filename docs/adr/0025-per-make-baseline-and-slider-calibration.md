# ADR-0025 — A camera-neutral global standard: per-maker baselines, global profile, calibrated sliders

**Status:** Accepted · 2026-09-26 (follow-up to ADR-0022…0024: validation beyond Canon and calibration of Auto)

**Context.** LUMEN Color was fitted on one camera, a Canon EOS 550D. We checked it against the embedded JPEGs of
other makers: 3 Nikon D3100 NEF, 7 Sony ILCE-6600 ARW and 1 Panasonic DMC-LX7 RW2. For Sony and the LX7 the render
was centre-cropped to the JPEG's 16:9 frame before comparing. Every non-Canon render came out brighter than the camera
JPEG (median gap: Nikon +0.64 EV, Sony +1.15 EV, Panasonic +0.69 EV; ΔE2000 9–13), because the +1 EV default baseline
was fitted on Canon. Separately, Auto (and any preset or Sync) had been tuned on the display-referred sliders. The PV2
linear sliders from ADR-0024 responded differently to the same values:

- Highlights was about 2× too strong;
- Shadows and Whites were too weak;
- Blacks had almost no effect, because its mask sat below the tones real photos contain;
- Contrast was about 0.7× as strong.

**Decision.** Nothing global may depend on one camera. Everything camera-specific lives in per-camera configuration.

- **Global standard, anchored photometrically.**
  - The default baseline is **0 EV**.
  - Every bundled profile maps scene middle grey (0.18, after the camera's baseline) to display middle grey
    (L\* 50), so each pivot follows from the curve's contrast and white.
  - This definition does not come from any camera.
- **Global LUMEN Color / LUMEN Neutral** (profile version 2).
  - The curve shape and saturation were refitted on pooled data from four makers, each maker weighted equally:
    17 Canon CR2, 3 Nikon NEF, 7 Sony ARW and 1 Panasonic RW2 against their embedded JPEGs.
  - LUMEN Color: contrast 1.426, white 1.108, pivot 0.5576, saturation 0.962.
  - LUMEN Neutral: contrast 1.2, white 1.1, pivot 0.685, saturation 0.9.
  - The Canon-fitted green and blue hue sectors are removed. They did not help the pooled set (mean ΔE2000 3.84
    without them, 3.87 with them). The sector mechanism stays for future per-camera profiles.
- **Per-maker baseline table** (`MAKE_BASELINE_EV`, keyed by LibRaw's `normalized_make`). It places each maker's middle
  grey at the standard and was fitted jointly with the global curve: Canon +1.36, Nikon +0.67, Sony +0.19,
  Panasonic +0.60 EV; later extended from rawsamples.ch files (median best baseline): Fujifilm +0.65 (26), Olympus
  +0.70 (27), Pentax +0.50 (21), Samsung +0.82 (6), Ricoh +0.66 (1). Fujifilm and Olympus split into two model
  clusters (sd ~0.5–0.6 EV), a per-model table is the upgrade path. Leica, Hasselblad and phone DNGs had no usable
  embedded JPEG and stay at 0 EV; Leica `.RAW` files decode as `Panasonic`. `.srw` and `.raw` are now accepted
  (the picker's `ACCEPT` derives from `RAW_EXTENSIONS`). A maker not in the table uses the neutral 0 EV. A DNG BaselineExposure in the file adds on top.
- **Tone sliders** are calibrated so a slider value moves a RAW the way it moves a display-referred photo. They were
  fitted by grid search (ΔE2000 between the PV2 render and the display-referred render) on mixed makers:

  | Slider     | Mask (EV) | Strength at ±100 |
  | ---------- | --------- | ---------------- |
  | Highlights | −0.5…+2.5 | 0.45 EV          |
  | Shadows    | −5.5…0    | 6 EV             |
  | Whites     | +0.5…+2.5 | 0.75 EV          |
  | Blacks     | −6.5…−1.5 | 1.8 EV           |
  | Contrast   | —         | 0.52 EV per EV   |

  Every slider at 0 is still an exact identity. Auto is unchanged: its values now mean on a RAW what they mean on a
  JPEG.

**Consequences.**

- Against the camera JPEGs (ΔE2000; Canon-fitted profile → global standard):

  | Maker         | ΔE2000      | Brightness gap | Chroma vs JPEG |
  | ------------- | ----------- | -------------- | -------------- |
  | Canon (101)   | 2.82 → 2.91 | 0.01 EV        | 1.17×          |
  | Nikon (3)     | ~5.4 → 4.99 | 0.06 EV        | 0.83×          |
  | Sony (7)      | ~2.6 → 2.22 | 0.02 EV        | 0.82×          |
  | Panasonic (1) | 6.1 → 5.79  | 0.07 EV        | 0.92×          |
  - Highlights clip no more than the camera JPEG on any maker.
  - Canon is no longer the fit target, so it gives up a little; the other makers gain.

- The remaining chroma spread between makers (0.82–1.17×) is each maker's own look. Per-camera "Camera Matching"
  would close it; the global profile deliberately does not.
- A camera from an unlisted maker (for example Fujifilm, Olympus/OM, Pentax, Leica, or a phone DNG without a
  BaselineExposure tag) opens at the neutral 0 EV, about 1.3 EV darker than a listed Canon. Adding one table entry
  fixes that.
- The values rest on few files for each non-Canon maker. They should move to per-model values, or to DNG
  BaselineExposure tables, as more cameras are measured.
- The PV2 golden references (`pv2-lumen-color`, `pv2-lumen-neutral`, `pv2-edit-amount`) were re-blessed. Non-RAW
  goldens and the WebGL2 = WebGPU = CPU parity test are unchanged.
