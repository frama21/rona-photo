/**
 * The largest JPEG embedded in a RAW file - the fallback when LibRaw cannot run.
 *
 * Nearly every RAW format (NEF, CR2, CR3, ARW, DNG, RW2, ORF, RAF, PEF…) carries a
 * camera-rendered JPEG preview, often full size. Phone browsers can fail to start
 * LibRaw's threaded WASM (shared memory needs a cross-origin-isolated page, and mobile
 * memory limits are tight); without this, a RAW import there would simply never
 * finish. The preview is 8-bit and camera-rendered, so Develop edits it like a JPEG -
 * worse than a real demosaic, far better than no photo.
 *
 * Parsing is a bounded walk over JPEG marker segments (untrusted input: every read is
 * range-checked, and candidates and scanned bytes are capped).
 */

export const MAX_CANDIDATES = 32

/** Smaller streams are thumbnails; a usable preview is bigger than this. */
export const MIN_JPEG_BYTES = 16 * 1024

/**
 * How much of a RAW's start is searched for its preview when previews are rebuilt. The preview only has to begin there;
 * searching more on the main thread costs more than LibRaw's worker does (measured on 18 MP CR2 files).
 */
export const PREVIEW_HEAD_BYTES = 1024 * 1024

/** How far a preview's aspect ratio may be from the photo's (a sensor has a few more pixels than its JPEG). */
export const PREVIEW_ASPECT_TOLERANCE = 0.01

/**
 * RAWs whose previews are rebuilt from the file's start: the result was compared with LibRaw's on real files, landscape and
 * portrait, and is the same pixels. A format joins after the same check: a picture turned by 180 degrees cannot be told
 * from its shape, and a DNG's raw data may itself be a JPEG.
 */
export const HEAD_PREVIEW_EXTENSIONS = new Set(["cr2", "rw2"])
