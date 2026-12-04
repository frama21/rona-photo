# ADR-0049 — Scale-aware detail parameters: Develop is the reference

**Status:** Accepted · 2026-12-03 (SRS-ENG-014, ADR-0026, ADR-0029, ADR-0030)

**Context.** An export looked different from Develop. Develop renders a source of at most 1920 px (the preview
resolution); the tiled export renders the full resolution (about 6000 px). These parameters were expressed in **output
pixels** and never scaled, so at export each covered about three times less of the frame:

| Parameter                        | Where                                | What was in pixels                                                |
| -------------------------------- | ------------------------------------ | ----------------------------------------------------------------- |
| Sharpening radius                | `FRAG_FINISH` / `MODULE_FINISH`      | `uTexel * radius`                                                 |
| Clarity and noise-reduction blur | `FRAG_BLUR` / `MODULE_BLUR`          | 5 taps at 1.5 half-resolution texels (about 12 px)                |
| Grain size                       | finish pass                          | cell `mix(1, 4, size)` pixels, keyed to the absolute output pixel |
| Mask refine (expand, smooth)     | coverage pass                        | `max(\|expand\|, smooth) * 40` pixels                             |
| Export halo                      | `halo.constant.ts`, `halo.helper.ts` | blur reach 14 px, sharpening radius + 1                           |

Vignette, dehaze, radial and linear mask feather, lens, defringe and retouch are already normalised to the frame and are
unchanged. Output sharpening ("Sharpen for") was merged into the user's Amount, with the user's radius.

**Decision (owner, 2026-12-03): Develop is the reference.** Existing edits keep the look they have in Develop; exports and
thumbnails change to match it.

1. **`detailScale`** (`RenderOptions.detailScale`, default 1) is
   `pxPerFrame / min(fullLongEdge, DETAIL_REF_PX)`, with `DETAIL_REF_PX = 1920` (a constant, not the project's
   `previewResolution`), `fullLongEdge` the long edge of the uncropped original, and `pxPerFrame` the long edge the whole
   **uncropped** frame has in this render (output long edge divided by the fraction the crop keeps, after quarter turns), so a
   crop does not change the scale. Develop at 1920 gives 1, a 6000 px export 3.125, a 2048 px export 1.07, a 1280 px thumbnail
   0.67, the golden frames (480 px original) 1. A scale within 0.005 of 1 (crop rounding) is exactly 1.
   (`detail-scale.helper.ts`.)
2. **It multiplies** the sharpening radius, the grain cell (still keyed to the absolute output pixel, so tiles stay
   bit-identical), the mask-refine radius, and the clarity / noise-reduction blur reach.
3. **Blur.** At scale 1 the exact current 5-tap kernel runs. Otherwise a separable Gaussian with sigma `2.534 * scale` (the standard deviation of the 5-tap kernel, so there is no jump at scale 1)
   half-resolution texels and `ceil(2.5 * sigma)` taps per side at one texel spacing (no spreading of 5 taps, which would
   alias), capped at 64 taps. The branch is on a uniform.
4. **Bit-identity at scale 1.** Every path multiplies by 1.0 or compares `scale == 1.0`, which is exact: Develop's output and
   the golden references do not change.
5. **Output sharpening** is its own unsharp term whose radius stays in output pixels; the user's radius is scaled. At scale 1
   the two have the same radius and are merged into one term, which is today's result exactly.
6. **Halo.** Blur and sharpening reach are `ceil(reach * max(1, scale))`; the preflight memory estimate uses that halo. The
   Gaussian reaches `2 * ceil(6.335 * scale)` px, always inside `14 * scale`.
7. **Callers.** Develop, the thumbnail render body (`renderRecordToCanvas`, shared by the hover previews) and the export tile
   renderer compute the scale for their own output size with the same helper.
8. **Signature.** `renderSignature` adds `ds: 1` only when a detail parameter is in use (sharpening Amount, clarity, noise
   reduction, grain, or a mask with expand or smooth), so only those thumbnails regenerate; every other signature is
   byte-identical.

**Visible consequence.** Exports of existing photos that use sharpening, clarity, noise reduction, grain or mask refine now
match Develop and therefore differ from earlier exports (earlier exports looked less sharpened, less smoothed, with finer
grain). Their Library thumbnails regenerate once.

**Caveat: preview resolution.** `previewResolution` 2560 or 3840 makes Develop itself render at 1.33 or 2, because the
reference is the constant 1920. A photo edited there keeps its Develop look at that resolution, and its export matches that
look; edits made at 1920 look different at 3840 than they did (the same difference an export had before). This is accepted:
the reference does not depend on a setting that changes what the user sees.

**Not covered.** Geometry that changes the frame size beyond crop and quarter turns (straighten cover scale) is ignored in
`pxPerFrame`. The export's decoded embedded preview (smaller than the original) is rendered against its own size.

**Tests.** `detail-scale.test.ts` (the table above, crop and rotation invariance, halo scaling, the sharpening split),
`render-signature.test.ts` (`ds` only with a detail parameter, other signatures byte-identical), the golden suite unchanged
at scale 1, and `e2e/flows/export-parity.spec.ts` (a 1920 px 16-bit TIFF export against Develop's canvas: mean ΔE2000 at
most 1, p95 at most 3).
New golden cases `detail-scale-half` (scale 0.5) and `detail-scale-3` (scale 3) cover the scaled path, whole frame and
tiled (`GoldenCase.detailScale`; the tiled harness reproduces the scale through the original's long edge).

## Export guards (same change)

The resolution was not the only way an export could silently differ from Develop. Three more are now handled:

1. **Photo match not fitted yet** (ADR-0032). `exportOnePhoto` calls `ensurePhotoMatch` before it builds the job: when
   `shouldMatch(image)` holds, the edit source is loaded and `storePhotoLook` fits the match, and the job is built from the
   photo's record as it is now. A failed fit never blocks the export; the photo is counted and the trace records
   `warning: "match-missing"`. Cost: the first export of a cold, never-opened RAW decodes it once more.
2. **Exported from the embedded camera preview** (LibRaw failed). Already counted; the trace now records
   `warning: "embedded-preview-source"` and the notice is a warning that names the look, not only the resolution.
3. **CPU fallback in the export worker** (crop and core adjustments only). Detected from the worker's `backend: "cpu"`;
   counted, traced as `warning: "cpu-fallback"`, and reported with a warning toast.

Notices are one toast per kind for the batch (with counts), using the existing toast service; "Copy diagnostics" prints
the warning codes. A per-photo notice would need a design-system component first. Tests: `export-guards.test.ts`.
