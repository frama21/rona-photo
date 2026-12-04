# ADR-0030 — One preview render contract: same source, same render body, same signature inputs

**Status:** Accepted · 2026-09-30 (SRS-LIB-014, SRS-ENG-014)

**Context.** After an edit, the History hover preview, and the Develop ▸ Profile previews (desktop hover, mobile strip),
did not look like the photo in Develop: colour, contrast and the camera profile differed. Traced in the code:

| Surface                                                          | Path before this ADR                                                                             | Result            |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ----------------- |
| Library grid, filmstrip, Compare, Develop open placeholder       | `useThumbnail` → `regenerate` → `renderRecordToCanvas` on the **linear** PV2 source              | correct           |
| History hover, preset tiles, Profile hover, mobile Profile strip | `renderSettingsPreview` → `renderRecordToCanvas` on the **8-bit demosaic JPEG** (`<id>-pv2.jpg`) | wrong for PV2 RAW |

The 8-bit demosaic is display-referred with the **default profile at Amount 100 already baked in** (ADR-0023) and the
PV2 linear-light tone maths skipped, so a different profile, a profile Amount, or Highlights/Shadows/… showed nothing
(or the wrong thing) on it: every profile tile was the same picture. Other divergences found: the profile tiles forced
Amount 100 while choosing a profile keeps the current Amount; hover renders piled up in the shared queue as the pointer
crossed the list; tile caches of different kinds shared one key space; the render signature ignored `enhanced`.
Retouch, LUT, masks (including AI-mask bitmaps) and crop were already applied by the shared render body.

**Decision.**

1. **A preview starts from Develop's own source.** `renderSettingsPreview` takes a PV2 RAW's linear image from the same
   shared load Develop uses (`loadEditSource`, so the open photo costs nothing extra) and renders it through
   `renderRecordToCanvas` with `linear`, exactly like the thumbnails and the live viewer: camera profile + Amount, tone,
   colour, retouch bake, LUT, masks, crop. A non-RAW keeps the stored 8-bit preview, which already is Develop's source for
   it. A RAW whose linear source cannot be built falls back to the 8-bit preview (as before). `renderRecordToCanvas` accepts
   a null bitmap when it is given a linear image (GPU only).
2. **History hover renders that step's own settings and masks** (`hovered.settings`, `hovered.masks`), never the current
   ones; its cache key is `history:<image>:<step>` and steps are immutable.
3. **Profile previews show the photo as it is now with only the profile swapped, at the current Amount** — the same result
   choosing the profile gives (`setAdjustment("cameraProfile.id")` leaves Amount alone). The active profile is marked
   (`aria-pressed`, ring). Keyboard focus shows the same preview as hover. Hovering never touches the history (nothing is
   written to the record). It reverts on pointer leave.
4. **Latest wins.** `renderSettingsPreview(..., signal)` drops a job whose signal was aborted before its turn (nothing is
   loaded or rendered), and the hover, tile-strip and History effects abort on cleanup, so a fast pointer never builds a
   backlog on the shared renderer.
5. **Cache keys are namespaced** (`preset:`, `profile:`, `lut:`, `hover:`, `history:`) and include the render signature.
6. **The signature covers what the pixels depend on.** It already hashed the settings (profile id and Amount, retouch, LUT
   file name, crop, tone), masks, `isRaw` and the process version; it now also hashes `enhanced` **only when set**, so
   every existing signature — and therefore every existing thumbnail — is unchanged (no forced regeneration).
   Undo/Redo, Sync/Paste, Auto and Reset change the record's settings, so they change the signature; restoring from
   `.rona-db.json` re-derives it. _Amended 2026-10-22:_ the LUT's content is now part of it. Applying a LUT stores
   `lut.hash` (FNV-1a of the file text, from `lutHashOf`) in the settings, so it is hashed with them; a re-import under the
   same file name with other content rewrites `lut.hash` on every photo that uses the name (`refreshLutHash`), and the
   renderer reloads the LUT when the hash changes. A photo whose LUT was applied before this has no hash and keeps its old
   signature (no forced regeneration); it only goes stale if that LUT is re-imported under the same name and not re-applied.
   _Amended 2026-12-03 by ADR-0048:_ a changed signature no longer waits for a cell on screen. The freshness service
   enqueues every record whose signature differs from `thumbSigs[id]`, mounted or not, and a failed render is retried.
   The default settings carry the `hash` key (undefined, so absent from JSON) because hydration drops unknown keys.
   An AI-mask bitmap is not hashed: `saveMaskBitmap` is the only writer and mints a fresh `uuid` ref per mask, so a ref
   is **immutable**; code that ever refines a mask bitmap in place must mint a new ref (the renderer also caches a mask
   bitmap by mask id, not by ref).
7. **Snapshots** preview like History does (_added 2026-10-22_): hovering or focusing a row in the Snapshots list renders
   that snapshot's own settings and masks (`snapshot:<image>:<id>` cache key, kept while the list is mounted — a snapshot
   never changes — and dropped on delete). On a phone the compact History chip lists the snapshots (always-visible
   restore/delete on touch; tapping the name previews instead of hovering).

**Tolerance and tests.** A preview is a JPEG (q0.8), so parity is measured against the JPEG round trip of Develop's own
canvas (the floor; ADR-0024 measured 1.2–1.4 ΔE2000 on photos). `tests/support/delta-e.ts` is a ΔE2000 implementation checked
against the Sharma reference pairs. `e2e/flows/preview-parity.spec.ts` (WebGL2 on SwiftShader; WebGPU canvases are not
captured by a headless screenshot) asserts:

- Develop vs preview and Develop vs the history step: within floor + 0.75 mean / + 2 p95;
- Library thumbnail vs Develop (thumbnail 1280 px vs Develop 1920 px, and the edit is regenerated lazily): within floor + 2 /
  - 4, the extra being what resolution-dependent effects do at a smaller output size; and thumbnail vs a preview rendered at
    the thumbnail's size: mean < 2.5, p95 < 6 (two JPEG encodes and the thumbnail's canvas downscale) — the same pipeline;
- a non-default profile at Amount 60 with tone and a history step for the RAW fixture, and an edited JPEG.

Measured on the LX7 fixture (profile RONA Neutral at Amount 60, +0.7 EV, +20 contrast): before this ADR the preview was at
ΔE mean 4.72 / p95 6.25 from Develop (floor 1.03), with a visible colour shift; after, within the floor plus margin. Another
profile's preview differs from the current one by ΔE mean 2.05 (before: exactly 0). `e2e/flows/profile-preview.spec.ts`
covers the desktop hover (and keyboard focus, active mark, no history step) and the phone strip on the same fixture.

**Consequences.** A preview of a RAW now uploads the 1920 px linear texture to the preview renderer instead of a 320 px 8-bit
one: the first preview of a photo costs ~0.7 s and the next ones ~30 ms in the dev build (measured), against a cheaper but
wrong render. Undo/Redo, Sync/Paste, Auto, Reset need no extra invalidation code: the signature is derived from the record.
