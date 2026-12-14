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
