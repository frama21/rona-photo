/**
 * HEIC/HEIF decoding via libheif-js (ADR-0019). Only Safari decodes HEIC natively; everywhere else
 * `createImageBitmap` rejects it, so decodeImageFile falls back to this. Lazy-loaded (~2 MB, WASM
 * inlined) only when a .heic appears; runs on the main thread like the TIFF path.
 */

/** Same pixel budget as TIFF: libheif allocates w·h·4 bytes from the file's declared size. */
export const MAX_HEIC_MEGAPIXELS = 512
