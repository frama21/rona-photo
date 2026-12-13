# ADR-0052 — Tone curve: point curves per channel and a parametric curve, baked into one 64-sample table

**Status:** Accepted · 2026-12-13 (owner request; REQ-UIK-003 "curve"; builds on ADR-0049, ADR-0048)

**Context.** The Light panel had no curve, the one tone control photographers expect beside the sliders. The owner asked
for it in Light, with Auto at the start of the panel's action row and Curve just left of the reset, for desktop and phone.
Lightroom's mobile Curve (studied on a phone, 2026-12-13) sets the flow: one curve per RGB, Red, Green and Blue, plus a
parametric mode of four regions with three movable splits; pressing the curve adds a point and drags it; the curve is
smooth through every point and cut at black and white; the parametric curve applies first, then the point curve.
A curve must look the same in Develop (WebGL2 or WebGPU), in the CPU fallback, in thumbnails and in the export
(ADR-0049), and an old database, preset or sidecar must keep loading.

**Decision.**

1. **Schema (additive).** `EditSettings.toneCurve`: `rgb`, `red`, `green`, `blue` as sorted `[x, y]` lists in 0..1
   (default the straight `[[0,0],[1,1]]`, 2 to 16 points), `shadows`, `darks`, `lights`, `highlights` (-100..100) and
   `shadowSplit`, `midtoneSplit`, `highlightSplit` (25/50/75, kept in order 5 % apart). It belongs to the Light panel
   (`PANEL_FIELDS.light`): Reset Light, partial presets and copy/sync carry it. Untrusted data is cleaned in
   `clampEditSettings` (`sanitizeCurvePoints`: finite, clamped, sorted, de-duplicated, capped; anything unusable becomes
   the straight line).
2. **Math in one place.** `tone-curve.helper.ts` (edit-settings entity): a natural cubic spline through the points, flat
   outside them and clamped to 0..1; a parametric curve of four cosine bumps centred on their regions, black and white
   fixed, made monotone; composed per channel as parametric → RGB → channel. The editor draws with the same functions.
3. **One baked table for every renderer.** `toneCurveTable` samples the composed curve at 64 inputs (r, g, b per
   sample); WebGL2 reads it as `uniform vec4 uCurve[64]`, WebGPU as slots `d[31..94]` of the adjust uniform block, the CPU
   fallback through `sampleToneCurve`; all interpolate linearly between samples (error well under one 8-bit level for a
   C2 spline). It applies in the adjust pass right after Contrast, in display-encoded values, so a PV2 RAW and a JPEG
   bend the same way. No texture and no new binding. A straight curve gives `null`: the pass skips it and an unedited
   photo renders bit-identical to before.
4. **Thumbnails.** `renderSignature` leaves a straight `toneCurve` out of the hashed settings, so adding the field keeps
   every existing signature (no thumbnail rebuild); a bent curve re-signs (ADR-0048).
5. **XMP.** Lightroom's `ToneCurvePV2012`, `…Red`, `…Green`, `…Blue` (rdf:Seq of "input, output" in 0..255) and
   `Parametric*` keys are now mapped both ways instead of being kept verbatim; `ToneCurveName2012` and the pre-2012
   `ToneCurve` stay in the verbatim extras. A photo imported before this change keeps a Lightroom curve only in its stored
   extras, which RONA no longer re-emits (accepted: re-importing the sidecar reads it into the curve).
6. **UI (design guide GraphEditor, "Kurva nada RONA").** The Light action row is `[Auto] … [Curve] [Reset]`. Curve is a
   toggle that opens the editor inline above Exposure on desktop, with chips RGB · Red · Green · Blue · Parametric and a
   reset for the shown mode. On the phone, as in Lightroom's mobile app, Curve is a mode: the sheet, tool row and bottom
   bar give way to a Curve bar (title, reset, Done; five round mode buttons, a ring in the channel's colour) and the
   graph is drawn over the photo, as large as the free space allows, its points a constant size on screen. Every
   gesture or key press is one undo step ("Curve Red", "Curve Shadows +40"). Points are keyboard sliders (arrows 1 %,
   Shift 5 %, Delete). Parametric has no slider rows (the owner found seven too many, 2026-12-13): each region of the
   graph is itself a keyboard slider, the region being dragged or focused is named in the readout ("Lights +20"), and
   the three splits are one track with three handles under the graph, as in Lightroom.
7. **Parity with Lightroom (checked 2026-12-13 on the same photo).** A two-point S-curve made in Lightroom mobile,
   measured from its screen, matches RONA's spline for the same points within 1.1/255 on average (2.5 at most, inside
   the measuring error). Applied to Lightroom's own base render of that photo, RONA's result differs from Lightroom's by
   3.1/255 on average (the curve itself moves pixels by 14.3), the rest coming from Lightroom bending tones in its wide
   working space where RONA bends display-encoded sRGB.

**Consequences.** Masks do not take a curve (global only). `.lrtemplate` presets carry only scalar keys, so their
parametric values import and their point curves do not. The uniform block of the WebGPU adjust pass grows from 30 to
95 vec4 (1.5 KB per frame); WebGL2 uses 65 more fragment uniform vectors (within the 224 guaranteed).
