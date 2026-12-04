# ADR-0033 — RAW on demand: the camera JPEG everywhere, a RAW decoded only when it is opened, 20 linear caches kept

**Status:** Accepted · 2026-10-22 (SRS-ENG-013, SRS-PRF). Supersedes ADR-0028 decision 4 (warm every RAW after an import)
and ADR-0029's read-ahead decode of the neighbours (reading a neighbour's _cached_ linear source stays).
_Superseded in part by [ADR-0050](0050-smart-preview.md) (2026-12-03):_ decision 2 (neighbours are never decoded; editing on the camera JPEG) — on a device that is not constrained the two neighbours are decoded in the background, and the JPEG is view-only; decision 3 (20 linear sources) — a byte budget replaces the count.

**Context.** With the photo match (ADR-0032) the camera's embedded JPEG and the decoded RAW look alike, and the owner
asked for a lighter app: every preview on the JPEG, the RAW decoded only for the export. Measured before deciding
(Panasonic LX7 fixture, DevTools MCP on SwiftShader):

| What it costs today                             | Number                                                          |
| ----------------------------------------------- | --------------------------------------------------------------- |
| Linear cache per RAW (1920 px, RGBA half float) | 16.7 MB (the camera JPEG: 0.5 MB); 74 RAWs ≈ 1.2 GB             |
| Background warm-up after an import              | ~3 s per LX7, ~7 s per 20+ MP RAW (ADR-0031); 74 ARW ≈ 5–9 min* |
| Linear sources held in memory (`MAX_CACHED` 6)  | up to ~150 MB                                                   |

\* extrapolated from the CR2 figures, not measured on ARW.

Editing on the JPEG instead of the RAW, the same settings rendered both ways (ΔE2000 per pixel, 640 px):

| Edit         | Mean | 95th percentile |
| ------------ | ---- | --------------- |
| none         | 5.8  | 15.0            |
| Exposure +1  | 6.7  | 16.0            |
| Contrast +40 | 7.0  | 17.4            |
| Shadows +70  | 5.7  | 13.4            |
| Temp 4000 K  | 6.8  | 15.4            |

The mean brightness agrees (110 vs 108 on 0-255), which is what the owner saw. But the 8-bit path runs other slider maths
(`webgl-renderer.service.ts`: Contrast…Blacks are display-referred there, PV2 tone on a linear source), the JPEG's clipped
highlights cannot be recovered and pushed shadows band. An editor on the JPEG with a RAW export would show one picture
and save another, most of all on a photo with a clipped sky — this fixture has little clipping, so the table understates
it. Export is unaffected either way: it decodes the original at full size itself (ADR-0026).

**Decision.**

1. **No RAW is decoded in the background after an import.** `importProfile()` loses `warmUp`. The Library and the
   filmstrip show the camera JPEG, which is the camera's look. Only RAWs that arrive with edits (a sidecar) are warmed,
   since their edits can only be drawn from the linear source; a moved project likewise warms only its edited RAWs whose
   thumbnail is behind (`!isThumbnailCurrent`).
2. **A RAW is decoded when it is opened.** Develop edits on the camera JPEG at once (ADR-0031 stage 1), decodes the RAW,
   fits the match (ADR-0032) and swaps; from then on the screen is what the export will be. Neighbours are read ahead
   only from the cache, never decoded.
3. **At most 20 linear sources stay on disk per project** (`LINEAR_CACHE_MAX`), the most recently read or written,
   in an order kept per browser in localStorage (the cache is per browser too; OPFS has no cheap directory listing).
   `trimLinearCache` deletes the oldest `-pv2.lin`; the small 8-bit preview stays. A project from before this, seen for the
   first time, takes all its RAWs as cached and keeps the last 20 (run when a project is opened). Without localStorage
   nothing is evicted (as before).
4. **The warm-up renders the thumbnail at once** (`renderThumbnailNow`), so an edited RAW's thumbnail is current before
   the limit can drop its linear source again — a lazily rendered thumbnail would wait for its cell to be on screen.
5. **A thumbnail never falls back to the 8-bit preview for a PV2 RAW** (with a GPU): with its linear source dropped, the
   thumbnail on disk stays until the RAW is decoded again (the 8-bit path would draw the edits with the other maths).
   _Amended 2026-12-03 by ADR-0048:_ the thumbnail no longer waits for the RAW to be opened. The freshness service enqueues
   it, and the queue decodes the RAW again at background priority (not on a constrained device, unless its cell is on
   screen) and renders through `renderThumbnailNow`; the 8-bit preview is still never used.

**Results** (LX7, DevTools MCP): after an import the job has one step ("Importing photos"), 0 linear files, 0 long tasks,
the thumbnail is the camera JPEG. Opening the photo: the preview stage, then the RAW in and matched (6.3 s on
SwiftShader), the Library thumbnail follows; with the order seeded with 20 entries the oldest was evicted and the photo
became the newest. `e2e/flows/raw-on-demand.spec.ts` covers the flow; `e2e/perf/import-batch.spec.ts` now asserts that an
import writes no linear source.

**Consequences.**

- Opening a RAW for the first time (or again after its cache was evicted) waits 2–7 s for the real decode; it is editable
  on the JPEG meanwhile, with the "Preview — loading the RAW…" note (ADR-0031's known limits apply in that window).
- Arrowing to the next RAW is a cold open unless it is among the 20 cached.
- Storage: ~20 × 16.7 MB ≈ 335 MB at most per project for linear sources, instead of one per RAW.
- An edited RAW whose linear source was evicted keeps its thumbnail; a Sync/Paste onto it decodes it
  (`sync-refresh.service`), so its thumbnail still updates.
- `ponytail:` only `-pv2.lin` is trimmed; the 8-bit `-pv2.jpg` (~0.5–1 MB) stays. Trim it too if storage is still short.
- `MAX_CACHED` (6 sources in memory) is unchanged.
