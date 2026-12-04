# ADR-0048 — Thumbnail freshness: every edit refreshes its thumbnail, mounted or not, and failures retry

**Status:** Accepted · 2026-12-03. Amends ADR-0030 §6 (the signature moves, the cell regenerates) and ADR-0033 decision 5
(an evicted linear source no longer keeps the old thumbnail until the RAW is opened).

**Context.** The owner reported that after an edit the Library grid and the Develop filmstrip sometimes keep the import
preview or an old look. Causes found in the code:

1. `renderer-lease.helper` memoised the creation promise once; a null or rejected creation (no WebGL2, lost context) was
   returned for the whole session, so every regeneration failed.
2. `thumbnail.service` recorded `${id}:${sig}` as attempted before rendering and refused to queue it again, so a failed
   regeneration was never retried for that signature.
3. A PV2 RAW whose linear cache was evicted (`LINEAR_CACHE_MAX` 20) returned false from `regenerate`; the old thumbnail
   stayed until the RAW was opened.
4. A missing `thumbSigs` entry made `useThumbnail` fall back to `SOURCE_SIG` (the import JPEG); `rebuild-assets` set
   `SOURCE_SIG` even on edited photos.
5. Develop edits (`writeBack`, `commitHistory`) emit no event and regeneration was lazy for mounted cells only, so
   off-screen Library and filmstrip cells stayed stale.

**Decision.**

1. **The renderer lease retries.** A null or rejected creation is not cached: the next `acquire` after
   `RENDERER_RETRY_MS` (5 s) creates again; inside the window callers use the CPU path. `dispose` resets it.
2. **Failures are counted, not remembered as done.** `attempted` is replaced by a per-`id:sig` failure count, recorded only
   after a definite failure (a render that returns false or throws). Up to `MAX_FAILURES` (3) tries, after 2 s, 8 s, 30 s.
   Concurrency stays 1, gated on idle and on a running import/export; the old picture stays until the new one is written.
   A job re-queues if the record moved on while it rendered.
3. **One freshness mechanism.** `thumbnail-freshness.service` subscribes to the catalog images, diffs by record reference,
   debounces 600 ms (a live drag keeps re-arming it) and enqueues every changed record whose signature differs from
   `thumbSigs[id]` (a missing entry counts as `SOURCE_SIG`) as a pinned job: scrolling a cell away does not drop it. This
   covers sliders, commits, undo/redo, reset, presets, Auto, paste/sync, MCP edits and a reopened project. A project
   switch drops its pending work (`project-switch.service`).
4. **An evicted linear source is decoded again.** For an edited PV2 RAW with no linear source the queue calls
   `warmEditSource` (background decode priority, then `renderThumbnailNow`), outside the render serial chain. On a
   constrained device (`importProfile().concurrency === 1`) only for a photo with a mounted cell, never in bulk. The 8-bit
   preview is still never used for a PV2 RAW (ADR-0033 decision 5).
5. **A rebuilt project regenerates edited photos.** `rebuildMissingAssets` calls `requestStaleThumbnails()` so edited photos
   left on `SOURCE_SIG` get a real regeneration.

**Consequences.**

- Thumbnails of edited photos can be rendered while their cells are off screen, one at a time and on idle; a large paste
  into hundreds of photos queues them all (as `sync-refresh` already did for its targets).
- A photo that keeps failing is tried 3 times, then left on its old picture until its signature changes or
  `invalidateThumbnail` is called; the renderer itself recovers after 5 s.
- A constrained device does not decode evicted RAWs in the background; they refresh when their cell is on screen.
- `ponytail:` the debounce re-arms on every change, so a drag longer than one pause renders once at the end.

**Tests.** `src/core/tests/unit/renderer-lease.test.ts` (retry after backoff), `src/shared/tests/unit/thumbnail-freshness.test.ts`
(debounce, diff, reset), `src/app/tests/unit/thumbnail-photo-match.test.ts` (evicted linear decoded again),
`e2e/flows/thumbnail-freshness.spec.ts` (slider, undo, paste, reopen; the MCP case is skipped: no test hook).
