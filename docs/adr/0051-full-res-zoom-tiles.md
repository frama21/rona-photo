# ADR-0051 — Full-resolution zoom tiles in Develop: the export's tiling draws the visible region over the Smart Preview

**Status:** Accepted · 2026-12-03 (SRS-ENG-013, SRS-PRF; builds on ADR-0026, ADR-0049, ADR-0050)

**Context.** Develop renders from a linear source of at most 1920 px (the Smart Preview, ADR-0050). Zoomed past it, on an
18-24 MP RAW, that source is only upscaled: the user cannot judge sharpness or noise, and the export (full resolution,
tiled, ADR-0026) shows detail Develop never showed. ADR-0049 already makes the detail parameters scale-aware, so a render
of the same photo at another output size has the same look; what is missing is the pixels. The cost is real: one AHD decode
of an 18 MP CR2 adds 385-447 MB of renderer memory (ADR-0050).

**Decision (owner, 2026-12-03).**

1. **Gate.** On a desktop full-resolution zoom is always available (with a GPU renderer). On a phone or tablet (touch-first
   or iOS, from `deviceHints()` in the import-profile helper) it is available only for a photo of at most 24 MP (rounded, so
   24.2 MP counts) **and** `navigator.deviceMemory` of at least 6 GB; a hidden figure counts as not enough. With the CPU
   fallback there is no full-resolution zoom. `canZoomFullRes` is the one function that decides.
2. **Outside the gate** zooming keeps today's upscaled view and the viewer shows a small "Preview detail" note (the
   `OpenStatus` pill without a spinner; "Detail pratinjau" in Indonesian), so the user knows it is not full resolution. The
   same note shows when a session cannot start (no original file, decode or storage failure, no GPU renderer in the worker).
3. **Reuse of the export's tiling, no second renderer.** A `ZoomSession` (`zoom-tiles.service.ts`, in the export worker, one
   instance of its own beside the export's) decodes the original through `decodeIntoCache` into the same OPFS / IndexedDB
   source tile cache, bakes the retouch spots like the export, and renders tiles with `createTileRenderer`, `padTile`,
   `sourceRegionForTile` and `computeHaloPx`. The cache holds the full-resolution linear source of **one photo at a time**,
   outside the JS heap; it is released when the photo changes or Develop is left. The session opens lazily, at the first
   zoom past the preview, not when a photo opens.
4. **Detail-scale parity.** The viewer asks for the frame at the display's resolution in device pixels, never above the
   photo's (`planZoomTiles`). The worker renders every tile with the whole-frame output size, so the detail scale (ADR-0049)
   is the export's at that size, and the halo is the export's for that scale (ADR-0026 / ADR-0049: reach grows with it).
   At one tile pixel per photo pixel the tiles are the pixels an export gives. Output sharpening is not applied (Develop
   has none; the export's is its own term).
5. **Viewer.** Zoom (screen px per preview px) above 1 asks for tiles. They lie on a 512 px grid of that output, so panning
   reuses them, and are drawn on an overlay canvas inside the frame that covers only the visible region; the normal canvas
   stays underneath, tiles fade in when the first one is ready, and a panned-over gap shows the preview. Pan and zoom wait
   150 ms before a request; a new request cancels the old one (the worker stops after its current tile), and tiles are asked
   for the viewport plus half a tile, centre first. The overlay is hidden while the normal canvas shows something else
   (before/after, crop and Guided Upright tools, the mask overlay).
6. **Invalidation.** Tiles belong to an epoch, the photo id and `renderVersion` (every edit, undo, source swap, renderer
   change). A new epoch drops all tiles at once and cancels the request in flight; the debounce means a slider drag shows the
   preview until it ends, and then the region is tiled again. A LUT or AI-mask change sends the worker a new setup. Retouch
   spots are baked into the cache: spots only added are baked on top; any other change to them decodes the source again.
7. **Memory budget.** The viewer keeps at most 64 MB of tiles (RGBA8, about 64 tiles of 512 px), least recently used out,
   evicted bitmaps closed. All rendering and decoding stays in the worker; the main thread only draws bitmaps.

**Consequences.**

- Zoomed in on a desktop the user sees the photo's own pixels, with the edit's real sharpening, clarity, noise reduction and
  grain, and what an export will look like. The first zoom past the preview waits for one full decode (about 2.2-2.4 s for a
  24 MP CR2 on a desktop, ADR-0050) while the preview is shown; a photo that is zoomed in stays tiled until it changes.
- The zoom worker adds one full decode's working set (385-447 MB for 18 MP) beside the Develop decode and the export
  worker. A phone below the gate never pays it.
- The "100 %" of the zoom controls is the preview's own resolution, so tiles start just above it; a 6000 px photo is 1:1 at
  about 312 %.
- Not covered: a view rotation animation (the overlay turns with the frame); a tile whose source region exceeds the GPU's
  texture limit is skipped and the preview shows there; a lost GPU context gets one new renderer per tile.
- Design system: the "Preview detail" note reuses the `OpenStatus` pill; the overlay has no visual style of its own.

**Tests.** `zoom-tiles.test.ts` (the gate, tile planning, halo parity with the export, retouch spot diff, tile LRU and epoch
invalidation) and `e2e/flows/zoom-full-res.spec.ts` (zoomed to 1:1 on the LX7 fixture, a window of the overlay against the
same window of a full-size 16-bit TIFF export: at most 2 LSB).
