# ADR-0029 — Develop opens from the linear source alone; neighbours are read ahead; superseded decodes are dropped

**Status:** Accepted · 2026-09-30 (SRS-ENG-013). _Amended 2026-10-22:_ the cold open is now two-stage, see [ADR-0031](0031-two-stage-raw-open.md). _Superseded in part by [ADR-0050](0050-smart-preview.md) (2026-12-03):_ decision 5 (read-ahead decodes) is restored for non-constrained devices, at background priority.
**Partly SUPERSEDED 2026-10-22** by
[ADR-0033](0033-raw-on-demand.md): a neighbour is read ahead only from its cached linear source, never decoded.

**Context.** Opening a RAW in Develop showed the photo (its Library thumbnail) with a spinner over it for a long time,
on every open. Read from the code (`use-render-pipeline.hook.ts`, `preview-loader.service.ts`), the spinner was the
hook's `loading` flag, cleared only when `loadEditSource` had resolved — and that waited for work the GPU does not need:

- **Warm** (linear source cached in OPFS): read the cache, then build the source's 8-bit rendering on the CPU
  (`linearToDisplayRgba`, one synchronous ~430 ms task, measured) and a bitmap from it. The 8-bit rendering only serves
  the CPU fallback and 8-bit tools (AI masks, Auto, geometry).
- **Cold**: the full decode, then a display render, then the JPEG + linear cache writes and a thumbnail invalidation, all
  awaited before the spinner went.
- No de-duplication (two callers decoded the same file twice), no prefetch of the neighbours, and a decode for a photo the
  user had already left still held the single LibRaw queue.

The brief assumed a preview-resolution source plus a later full-resolution one. There is none in Develop: the one and only
source is already the "Preview resolution" linear image (1920 px by default); full-size decoding exists only in the tiled
export (ADR-0026). So there is no second source to swap in, and nothing about resolution-dependent tools (sharpen radius in
source texels, blur reach of ~14 px, grain per output pixel) changes between "preview" and "full" in Develop: they already
run at preview size, exactly as before. Export is untouched.

_Amended 2026-12-03 by ADR-0049:_ the statement that nothing changes with resolution no longer holds for those tools. They are
scaled by the render's size relative to Develop's 1920 px, so a full-resolution export now matches Develop.

**Decision.**

1. **Open from the linear image alone.** `openEditSource` returns as soon as a RAW's linear image is available — from the
   cache or from a photo read ahead — with `bitmap: null`. The render controller renders a linear source on the GPU without
   a bitmap (`setSource(null, linear)`), sized from the linear image; the bitmap arrives later through `setBitmap` and only
   feeds the CPU fallback. The 8-bit rendering is built in 12 ms slices (`linearToDisplayRgbaAsync`, identical output,
   tested) and `complete` resolves when it is done. Without a GPU the wait goes on until the bitmap exists.
2. **The spinner is a small note.** `OpenStatus` replaces the centred spinner: "Loading image…" until the photo can be
   edited, then "Refining…" (after 400 ms) while the 8-bit rendering finishes. It is a `role="status"` live region at the top
   edge, takes no pointer events, does not spin under reduced motion, and never shifts layout. The thumbnail cross-fade
   (ADR-0024) is unchanged, so there is no colour jump.
3. **Cold decodes no longer wait for the cache writes** (`cachePreview` runs in the background; it draws the bitmap before
   anything can evict it).
4. **One load per photo.** Loads are joined by photo id. Callers that pass an `AbortSignal` (Develop) count as interested
   while their signal is live; when the last one moves on the decode is aborted — a decode still waiting for the LibRaw queue
   is dropped (`enqueue(job, signal)`, no embedded-preview fallback for an abort). A caller with no signal (masking, AI,
   sync) always keeps a load alive.
5. **Read-ahead.** After the open photo settles (800 ms), `usePrefetchNeighbours` prefetches the next then the previous photo
   of the current filmstrip order: a cached linear image is read into memory (at most 2 kept, ~20 MB each); a RAW with no
   cache is decoded through the shared load only on devices that are not constrained (ADR-0028's `importProfile`).

**Results** (`e2e/perf/develop-open.spec.ts`, production build, Playwright Chromium, software GL, 3 CR2, click → "Loading
image…" gone; single runs, the warm/cold opens vary by ±1–2 s between runs because the first GPU frame compiles shaders on
the CPU):

| Profile          | Open           | Before    | After            |
| ---------------- | -------------- | --------- | ---------------- |
| desktop (×1)     | switch to next | 3,919 ms  | 631 ms           |
|                  | warm (disk)    | 2,425 ms  | 1,228–2,098 ms   |
|                  | cold           | 7,213 ms  | 7,166–7,712 ms   |
| low-end (CPU ×4) | switch to next | 6,192 ms  | 790 ms           |
|                  | warm (disk)    | 5,317 ms  | 4,635 ms         |
|                  | cold           | 10,390 ms | 10,726–10,996 ms |

The cold open is unchanged on purpose: it is the full AHD demosaic, which is what the editing source and the export are made
from, so it is not shortened at the cost of quality; in practice most photos are warm (ADR-0028's warm-up, and the read-ahead).
Micro-measurement of the critical path before the first GPU frame (dev build): warm open before = cache read 40 ms + sync CPU
conversion 430 ms + bitmap 8 ms; after = cache read 40 ms (the 460 ms conversion moved off it, in ≤ 12 ms slices). The long
task left in these traces (~0.6–1.0 s) is the first GPU frame under software GL (shader compile + render); it is identical
before and after.

**Consequences.** `EditSource.bitmap` stays non-null for every existing consumer of `loadEditSource`/`loadEditBitmap`; only
`openEditSource` (Develop) may see a linear-first open. A superseded decode already running in LibRaw cannot be interrupted
(only queued ones are dropped). Read-ahead keeps at most two extra linear images in memory and, on constrained devices, never
decodes.

## Addendum — decodes are ranked, cancellable and interruptible (2026-09-30)

Read-ahead and warm-up decodes went into the same one-at-a-time LibRaw queue as the photo being opened and could not be
cancelled or overtaken: paging quickly through photos that were not cached yet lined up one 2–3 s decode per neighbour of every
photo passed, and the one on screen waited behind all of them ("stuck"). The queue (`core/codecs/decode/services/decode-queue.service.ts`)
now ranks decodes: a foreground decode (opening a photo, an import) goes before any background one (read-ahead, warm-up);
a **running** background decode is stopped (its LibRaw worker disposed) as soon as a foreground one arrives; a decode whose
caller walked away is dropped from the queue or stopped. A background load that is joined by an open is promoted in place (one
decode, not two). The read-ahead is aborted when the user moves to another photo, the warm-up retries once, at the end, a photo
whose decode was stopped for an open. Measured: six quick arrow presses over six uncached photos leave one decode for the photo
finally shown (3.2 s) instead of a queue of one per photo passed.
