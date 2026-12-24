/**
 * HEIC/HEIF decoding via libheif-js (ADR-0019). Only Safari decodes HEIC natively; everywhere else
 * `createImageBitmap` rejects it, so decodeImageFile falls back to this. Lazy-loaded (~2 MB, WASM
 * inlined) only when a .heic appears; runs on the main thread like the TIFF path.
 */

/** Same pixel budget as TIFF: libheif allocates w·h·4 bytes from the file's declared size. */
export const MAX_HEIC_MEGAPIXELS = 512

/** libheif's enum values: heif_colorspace_RGB, heif_chroma_interleaved_RRGGBB_LE, heif_channel_interleaved. */
export const HEIF_COLORSPACE_RGB = 1
export const HEIF_CHROMA_RRGGBB_LE = 14
export const HEIF_CHANNEL_INTERLEAVED = 10
/** The "nclx" colour profile type. */
export const HEIF_NCLX = 0x6e636c78
/** nclx colour primaries and transfer characteristics, by their ITU-T H.273 code. Primaries 2 is "unspecified". */
export const NCLX_PRIMARIES: Record<number, string> = { 1: "srgb", 2: "srgb", 9: "bt2020", 12: "p3" }
export const NCLX_TRANSFERS: Record<number, string> = {
  1: "bt709",
  2: "srgb",
  6: "bt709",
  8: "linear",
  13: "srgb",
  14: "bt709",
  15: "bt709"
}
