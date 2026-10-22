# ADR-0028 — Staged import: embedded preview first, warm the PV2 source in the background

**Status:** Accepted · 2026-09-30 (REQ-PRF; SRS-PRF import requirements). **Decision 4 SUPERSEDED 2026-10-22** by
[ADR-0033](0033-raw-on-demand.md): no RAW is warmed after an import except those that arrive with edits.

**Context.** Importing ~100 RAWs was slow, and nothing showed until the first 8 photos were completely done.

Measured on 101 Canon CR2 (avg 23 MB, 5184 × 3456), Chrome 154 headless, dev server, software GL, CPU ×1,
one-photo-at-a-time pipeline of v2.6.0 (`tests/perf` method: stage timers in dev builds, `window.__lumenImportPerf`):

| Stage (mean per file)                                          | ms                            |
| -------------------------------------------------------------- | ----------------------------- |
| EXIF (exifreader)                                              | 58                            |
| **decode** (`decodeRawForImport`)                              | **1,497**                     |
| — of which LibRaw half-size demosaic (in the LibRaw worker)    | 542                           |
| — of which `toLinear` (main thread)                            | 201                           |
| — of which `renderDisplayBitmap` (main thread, GPU + readback) | 643                           |
| pHash                                                          | < 1                           |
| thumbnails ×3 + preview: encode                                | 79                            |
| thumbnails: write                                              | 8                             |
| **wall, 101 files**                                            | **167.8 s**                   |
| time to first photo                                            | 14.4 s                        |
| main-thread long tasks                                         | 105, 83.0 s total, max 932 ms |

Root cause: `decodeRawForImport` only takes the camera's embedded JPEG when LibRaw announces `thumb_format === "jpeg"`.
A CR2 reports its 5184 × 3456 preview with format `"unknown"` (settled only once unpacked), so every CR2 fell through to
a half-size demosaic plus a GPU render. Nothing else was parallel: `importFiles` awaited each stage of each file, flushed
to the store every 8 records, had no cancel, and no progress beyond a percentage.

**Decision.**

1. **Embedded preview first (stage A).** The gate also accepts `"unknown"` when the announced size is ≥ 1024 px (the
   512 px iPhone-DNG mask guard is unchanged), and the returned bytes must start with a JPEG marker. The bitmap is scaled
   to the preview size by the browser (off the main thread). The camera's own look is the Library thumbnail until stage B.
2. **Bounded, ordered pipeline.** Up to `importProfile().concurrency` photos are processed at once (2 on a desktop
   class device, 1 on constrained ones — the device classes of ADR-0026: phone, tablet, iOS, unknown or < 8 GB memory,
   < 4 cores). LibRaw stays one at a time in its worker; the overlap hides encode and write time. Results are checked for
   duplicates (**pHash before insertion**) and added to the catalog strictly in file order, in batches of 1, 2, 4, 8, so
   the first photo appears at once and the grid is not re-rendered per file. Autosave keeps its debounce.
3. **Honest progress and cancel.** The status bar shows "Importing N of M · about T left" (after 3 photos), with the ✕
   (`markCancellable`, `operation-cancel.service`). The dialog closes when the import starts so the Library fills up
   behind it. Cancelling keeps what was added, drops the assets of the photo in flight, and reports "kept N".
4. **Warm-up (stage B).** After an import, on devices that are not constrained, each RAW's PV2 linear source is built
   and cached one photo at a time, only when the main thread is idle and nothing else runs (no import/export/enhance
   operation, Develop closed). It uses the same `decodeAndCache` as the first Develop open, so the Library thumbnail
   settles onto the Develop look (`invalidateThumbnail`) and Develop opens warm. It never touches the in-memory source
   cache, is superseded by the next import or a project switch, and is skipped on constrained devices.
5. **No quality change.** The editing source and the export pipeline are untouched: the PV2 source is still the AHD
   full decode of `decodeRawFull`, the same values as before (its area-average is now cooperative — it yields every
   12 ms — and is tested to be bit-identical to the synchronous one).

**Results** (`e2e/perf/import-batch.spec.ts`, production build, Playwright Chromium, software GL, 12 CR2, browser-storage
project; "first photo" = first cell visible to the user — before this ADR the Import dialog covered the Library until it
finished):

| Profile                    | Metric                 | Before (v2.6.0)                | After                               |
| -------------------------- | ---------------------- | ------------------------------ | ----------------------------------- |
| desktop (×1)               | first photo visible    | 19.96 s                        | 0.87 s                              |
|                            | total (per file)       | 19.97 s (1,664 ms)             | 3.9 s (325 ms)                      |
|                            | main-thread long tasks | 12, 8.4 s total, max 791 ms    | 0                                   |
| low-end (CPU ×4)           | first photo visible    | 32.7 s                         | 1.9 s                               |
|                            | total (per file)       | 32.7 s (2,726 ms)              | 10.0 s (833 ms)                     |
|                            | main-thread long tasks | 13, 16.9 s total, max 1,572 ms | 2, 131 ms total, max 76 ms          |
| warm-up (after the import) | 12 RAWs                | —                              | 39 s desktop, 58 s ×4; 0 long tasks |

Dev-server run on all 101 CR2 (stage timers, CPU ×1): 167.8 s → 28.1 s; first photo in the store 14.4 s → 0.46 s; long
tasks 105 (83.0 s, max 932 ms) → 112 (8.4 s, max 100 ms; React dev-mode commits of the grid, not import work).
The 101-CR2 set is not in the repo: point `LUMEN_PERF_RAW_DIR` at any folder of RAWs.

**Consequences.**

- A cold RAW's Library thumbnail is the camera's JPEG until warm-up (or a Develop open) has produced the linear
  source. This is the "cold-RAW thumbnail heals to match Develop" behaviour that already existed for embedded-preview
  imports; it now applies to every RAW. On constrained devices it lasts until the photo is opened. The brief's
  "Library preview rendered through PV2" cannot hold for an 8-bit JPEG at import time; it holds once the linear source
  exists.
- pHash of a RAW is now taken from the embedded JPEG. Duplicate detection compares hashes exactly, so a RAW imported by
  an older build (hash of a demosaic render) may not match its new copy. Near-match comparison was left out on purpose:
  an 8 × 8 average hash is coarse and burst shots would collide. _Amended 2026-10-22: see the addendum below._
- Warm-up long tasks in software-GL headless Chrome reach ~0.9 s per photo (synchronous GPU readback); real GPUs are
  expected to be much shorter but this was not measured. The CPU display fallback is not yet chunked.
- Dev builds only: per-stage timers (`window.__lumenImportPerf`) and `__lumenSkipOriginalCopy` for perf runs.

## Addendum — the user sees the stages (2026-09-30)

The status bar has room for one line (and not at all on a phone, where the navbar shows a truncated label), and the background
warm-up was silent, so it was not visible that a job was still running or why. A job now carries what the user needs to
follow it: `Operation` gained `detail` (a second line: the photo being read, or what the step is for), `steps`/`stepIndex`
(the named stages) and `background` (a job that runs quietly and never holds back thumbnails or other background work —
`thumbnail.service` and the warm-up gate on non-background operations only). `patchOperation` changes those fields.

An import is one job in two steps: **Importing photos** ("Importing 4 of 8 · about 1 s left", "Now: _MG_8490.CR2", and what
the step does), then, for RAWs on a capable device, **Preparing photos for editing** ("… 3 of 8", why it is there, and a
"Paused while you edit or another job runs" message while it waits). The warm-up takes over the same operation
(`warmLinearCaches(ids, opId)`), so progress, the ✕ and the messages stay in one card, and the job is completed when the
warm-up ends, is cancelled or is superseded. Rebuilding the previews of a moved project is the same shape (**Rebuilding
previews** → **Preparing photos for editing**), and a warm-up with no job before it gets a job of its own.

`ActivityPanel` (`app/router/layouts/activity/`) shows every running job on every screen size — bottom-right above the status
bar on desktop, full width above the bottom edge on a phone: label, progress bar and percentage, the step checklist
(done / running / waiting), the detail line, a details toggle and the cancel. Screen readers get the stage name in a polite
live region, not every progress tick; the spinner does not spin under reduced motion.

## Addendum — near-match duplicates, and a quieter warm-up (2026-10-22)

**Near-match.** "Don't import suspected duplicates" now also skips a file whose 64-bit average hash differs from a known
one by at most `NEAR_DUPLICATE_MAX_BITS = 2` bits (`isNearDuplicate`, exact match first, then a Hamming scan with the
existing `phashDistance`). That absorbs a re-encode, a resize and the camera's JPEG against the file's own copy. It
reverses the earlier decision to compare exactly only, for the narrow case the owner asked for, and the original concern
stands: an 8 × 8 hash cannot tell a burst frame from its neighbour, and a skipped file's assets are deleted, so an
unwanted skip is silent. The threshold is deliberately tight and has no UI. It does **not** repair the old-build/new-build
RAW mismatch (those hashes can differ by far more than two bits); only re-hashing would.

**Warm-up and rebuild.** The background warm-up now also waits while the tab is hidden (`foregroundBusy`), and
`importProfile()` goes frugal — one photo at a time, no optional warm-up, edited RAWs still warmed — on Data Saver
(`navigator.connection.saveData`) or a low battery that is not charging (`battery.service.ts`, Chromium only, best
effort). The idle wait is `requestIdleCallback` with a 2000 ms timeout, so under sustained load the warm-up still runs
after 2 s at the latest; that is intended. The rebuild phase of a moved project is not idle-gated.
