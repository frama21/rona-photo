# ADR-0032 — Photo match: the default profile is fitted to the camera preview when the RAW loads

**Status:** Accepted · 2026-10-22 (SRS-ENG-013). Builds on ADR-0031 (two-stage open) and ADR-0025 (camera-neutral profile).

**Context.** With the two-stage open (ADR-0031) a cold RAW is edited from the camera's JPEG preview, then swapped for the real
decode, which renders through the bundled "LUMEN Color" profile. The two do not look alike: the camera applied its own tone
curve and colour, so the photo changed colour at the swap. The owner asked for the RAW to take on the preview's colour
automatically when it loads.

**What is possible.** A spike (ADR-0031, follow-up) showed the camera's look is not reproducible bit for bit: it has local tone
mapping, sharpening and a slightly different framing, which no colour transform can mimic. What a global transform can do is
shrink the _colour_ difference. Fitted to one LX7 photo, judged on coarse blocks and on blocks held out of the fit, the mean
ΔE2000 to the preview went from 3.6 (bundled profile) to 2.5 with a curve, a saturation and two hue sectors; a per-channel
curve gave the same, and R/B gains added nothing (white balance already agrees).

**Decision.**

1. **A per-photo refinement of the default profile.** `EditSettings.cameraProfile.match` (optional) holds a curve
   (`contrast`, `pivot`, `white`), a saturation and up to two hue sectors. When the profile is the default `lumen-color` and a
   match exists, `cameraProfileFor` uses those numbers instead of the bundled ones; any other profile ignores it. It is the
   existing profile model, so it travels as the same uniforms: **no shader change**, and the golden images are unchanged.
2. **Fitted once, when the RAW first loads** (`matchPhotoLook`, `core/color/profiles/helpers/photo-match.helper.ts`). The
   photo's linear image and its camera preview (the embedded JPEG import stored) are each averaged into 64 × 36 blocks in
   linear light; a Nelder–Mead search (4 parameters, then 12) minimises ΔE2000 on half the blocks and is judged on the other
   half. It is kept only if it beats the bundled profile by at least 8% there, and is skipped when the bundled profile is already
   within ΔE 0.75, when the preview's shape differs from the photo's by more than 1.5%, or when the photo's profile is not the
   default. It yields to the main thread while it runs (about a second at CPU ×1).
3. **One change at the swap, not two.** On a cold open the fit runs before the swap and the real decode appears already in the
   match; the preview stays up until then. A photo opened from its cached linear image has no preview stage: its match is
   fitted in the background and applied when ready.
4. **It is not an edit.** `applyPhotoMatch` changes the record without a history step, without marking the photo processed and
   without an edit date; `isSettingsModified`/`isPanelModified` ignore it; steps taken before it get the same look; undoing to
   the start keeps it. `ImageRecord.photoMatchTried` records that a fit was attempted, so it is not repeated at every open.
5. **It belongs to one photo.** `extractPanels` (presets, sync, paste) drops it. It is validated on hydrate (`readPhotoMatch`),
   because a sidecar is untrusted and these numbers reach the GPU; an invalid one is dropped. It is absent from the defaults,
   so no existing thumbnail signature changes. XMP still names the profile "LUMEN Color" and does not carry the numbers.

**Measured.** Colour change at the swap on the LX7 fixture (ΔE2000 between the canvas at stage 1 and at stage 2, 96 × 54 blocks,
Chromium on SwiftShader, CPU ×6 so stage 1 lasts):

|                          | Mean | 95th percentile |
| ------------------------ | ---- | --------------- |
| Bundled profile (before) | 3.38 | 6.65            |
| Photo match              | 2.52 | 6.71            |

**Limits (state them to users).** The swap still changes the photo a little: the mean drops by about a quarter, and a ΔE of
about 2.5 can be seen side by side. The 95th percentile does not move: it is the camera's sharpening and local contrast and
a few pixels of framing, not colour. Exports are built from the RAW through the same profile, so they match the screen after
the swap, not the camera JPEG. One photo and one camera were measured; a second camera, or a photo the camera processed
heavily (HDR, D-Lighting), may fit better or worse, which is why a fit that does not help is dropped.

## Addendum — tone from the histogram, fitted in the warm-up, black-and-white previews (2026-10-22)

The owner asked for the camera preview's look to be taken when the photo is imported, from its histogram, and kept as that
photo's own LUMEN Color. What changed:

1. **Tone from the histogram.** A profile maps RAW data to a look, so it cannot come from the JPEG alone; but the preview's
   luma histogram fixes the tone curve without needing the two images to line up. `toneTargets` pairs the preview's luma
   quantiles (2 % to 98 %, a 128 × 72 sample) with the RAW samples of the same brightness rank; quantiles where the preview
   clipped (≤ 2 or ≥ 253) are left out, so its clipped highlights do not pull the curve. `fitTone` fits contrast, pivot and
   white to them. Saturation and the two hue sectors are then fitted on the blocks with that curve held. Two block fits that
   also move the curve still compete; the histogram's curve is kept unless one of them is more than 5 % better on held-out
   blocks. A candidate whose tone is further from the histogram than the bundled profile is dropped: it learnt blocks that
   did not line up (a shuffled-preview unit test showed the old block-only fit accepting such a curve).
2. **Fitted in the background warm-up** (ADR-0028 stage B), right after the linear source is built, so the Library thumbnail
   is re-rendered once, already in the camera's look, before Develop is opened. Develop still fits a photo the warm-up did
   not reach (constrained devices have no warm-up). One path for both (`photo-match.service.ts`: `shouldMatch`,
   `fitPhotoLook`, `applyPhotoLookToRecord`); a record is written once (`photoMatchTried`), and the warm-up leaves a record
   alone while Develop is open.
3. **A black-and-white preview is followed.** If the preview's mid-tone blocks have a mean Lab chroma below 2 while the RAW's
   rendering is above 8 (so a grey scene is not mistaken for one), the photo is set `monochrome` as one history step,
   "Monochrome (from camera)", which Undo takes back to colour. Only the tone is fitted then.
4. The default profile reads "LUMEN Color · matched to camera" when a photo has a match.
5. **Thumbnails never show the bundled profile before the match** (owner report the same day: Library and the Develop
   filmstrip were darker than Develop). `thumbnail.service.regenerate` rendered an unmatched RAW from its linear source with
   the bundled profile whenever a cell asked for it: after "Rebuilding previews" (which writes the camera JPEG), before the
   warm-up reached the photo, and for every RAW imported before the match existed (whose bundled thumbnail was never called
   stale). Now `isThumbnailCurrent` treats an unmatched PV2 RAW as stale, and `regenerate` fits it first
   (`storePhotoLook`, one fit per photo shared with the warm-up) and renders the matched record; with no linear source yet
   it keeps the camera JPEG. The photo open in Develop is left to Develop (`activeImageId`), whose store would otherwise
   write over a record changed under it. Checked in Chrome (DevTools MCP): one thumbnail generation written, already
   matched; filmstrip vs Develop ΔE 1.30 mean (the JPEG floor), vs the bundled rendering 2.46.

**Measured** (Panasonic LX7 fixture, Chromium on SwiftShader, CPU ×1):

|                                 | Bundled | Block fit (before) | Histogram + blocks (now) |
| ------------------------------- | ------- | ------------------ | ------------------------ |
| Held-out block ΔE2000 (mean)    | 3.0     | 2.13               | 2.09                     |
| Luma histogram distance (0-255) | 3.40    | 2.54               | 2.11                     |
| Fit time                        | —       | 623 ms             | 937 ms                   |

The extra sampling pass is ~21 ms (1920 px source); no long task during the fit. After an import the match is in about
3.2 s later (decode + fit), and the Library thumbnail's ΔE to the camera thumbnail falls from 4.25 to 3.61 (mean,
`e2e/flows/warmup-photo-match.spec.ts`). The fitted `white` reached its upper bound (2) on this photo, so the bound may be
limiting; not widened (the shader range and `readPhotoMatch` agree on it). Not measured: a large CR2 set
(`e2e/perf/import-batch.spec.ts` needs `LUMEN_PERF_RAW_DIR`), a second camera, a real black-and-white RAW.

## Addendum — the match survives resets, presets and sync; version of the fit (2026-10-22)

**Owner report.** Import, open an unedited RAW, click Reset in Light: the photo went dark and stayed so. Reproduced in
Chrome (DevTools MCP): `cameraProfile` went from `{ id, amount, match }` to `{ id, amount }`, so the bundled profile was
back (much darker on an indoor Sony ARW), and `photoMatchTried` stayed true, so the match was never fitted again. Undo
did not help either: the base state took the match from a record that had lost it.

**Cause.** The match lives in `editSettings.cameraProfile`, and every path that replaces `cameraProfile` whole dropped it:
`resetPanel` (Light includes `cameraProfile`), Reset All (`createDefaultEditSettings`), `applyPartialSettings` (presets,
Auto, Sync/Paste: the target lost its own match, as `extractPanels` does not copy the source's), and `restoreState` (a
snapshot taken before the match).

**Decision.**

1. `keepPhotoMatch(next, own)` (`edit-settings/helpers/photo-match.helper.ts`): the result carries the photo's own match,
   whatever `next` holds; a foreign one (another photo's, an untrusted preset's) never lands. Used by `resetPanel`,
   `applyPartialSettings` and the editor's `restoreState` (Reset All, undo/redo, snapshots). Reset Light still resets the
   profile choice (id, Amount); only the camera look stays. Reset HSL still turns `monochrome` off: that one is an edit.
2. `ImageRecord.photoMatchTried` becomes `photoMatchVersion` (`PHOTO_MATCH_VERSION` = 1). A record from an earlier
   version (or with the flag only) and no match is fitted once more, so photos that lost their match get it back on their
   next open or thumbnail. A refit never adds the "Monochrome (from camera)" step again when the history already has it.

**Checked** in Chrome (DevTools MCP, LX7): a photo broken by the old Reset Light got its match back on reload; Reset
Light, Reset All, Undo, Undo to the start and a preset kept it, the picture unchanged by Reset Light; no console errors.

## Addendum — every rendering of a matched RAW uses its match (2026-10-22)

**Owner report.** Edit a photo, then Before / After (desktop) or hold the photo (phone): "before" lost the camera look.
Reproduced in Chrome (DevTools MCP): with no edits, Before differed from After (bundled profile, more saturated and
contrasty). Both renderers drew a PV2 RAW's original with `createDefaultEditSettings()`, which has no match.

**Audit of every path that renders a RAW "at its defaults" or through the bundled `LUMEN_COLOR`:**

| Path                                                                               | Was                                     | Now                                                                                  |
| ---------------------------------------------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------ |
| Before / After, hold on a phone (WebGL2, WebGPU)                                   | default settings                        | `keepPhotoMatch(defaults, settings)`                                                 |
| 8-bit tools: Auto, Auto WB, AI masks, Upright, **AI Enhance** (baked into its DNG) | `loadEditBitmap` = bundled 8-bit render | `loadEditBitmap` renders a matched photo with its match (cached per photo and match) |
| Preview of a snapshot or step saved before the match                               | its settings as stored                  | `renderSettingsPreview` carries the photo's own match                                |
| Export on the CPU tile renderer                                                    | `linearToDisplayRgba` bundled           | `TileRendererSetup.match`                                                            |
| WebGL2 without float render targets (8-bit upload of a linear source)              | bundled                                 | re-uploaded with the settings' match when it changes                                 |

`linearToDisplayRgba(Async)` and `renderDisplayBitmap` take an optional match. Unchanged and already right: Develop's
After, thumbnails, filmstrip, Compare, the GPU export, preset/History/profile previews, Sync/Paste/Reset/Undo/restore.
`ponytail:` Develop with no GPU at all (`RenderController.renderCpu`) still draws the open source's 8-bit bitmap, which is
the bundled look until the photo is reopened; such browsers are not otherwise supported for editing.

**Checked** (DevTools MCP, LX7): histograms of Before and After identical with no edits, and Before with Exposure +1
identical to the unedited After; the 8-bit tool source equals the matched rendering (ΔE 0.00; it was 2.11 from it).
`raw-on-demand.spec.ts` asserts Before == After on an unedited photo.
