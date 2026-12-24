/** Image format tables shared by decoding and import (moved out of shared/config so the engine stays self-contained). */

/** RAW formats — detected & cataloged; decoded by LibRaw WASM. */
export const RAW_EXTENSIONS = new Set([
  "cr2",
  "cr3",
  "nef",
  "nrw",
  "arw",
  "raf",
  "orf",
  "rw2",
  "dng",
  "pef",
  "rwl",
  "3fr",
  "fff",
  "iiq",
  "srw",
  "raw",
  // Older and niche cameras; one line each, so a format LibRaw fails on can be dropped alone.
  "crw",
  "sr2",
  "srf",
  "erf",
  "mrw",
  "mef",
  "mos",
  "dcr",
  "kdc",
  "x3f",
  "gpr"
])

/** Formats the browser can typically decode natively or with bundled decoders. */
const EDITABLE_EXTENSIONS = new Set([
  "jpg",
  "jpeg",
  "png",
  "webp",
  "gif",
  "bmp",
  "avif",
  "tif",
  "tiff",
  "heic",
  "heif",
  "hif",
  "jfif",
  "jxl",
  // Plain JPEG 2000 only (JP2 file and raw codestream); .jpf/.jpx are the JPX extensions of Part 2.
  "jp2",
  "j2k",
  "j2c"
])

export const IMPORTABLE_EXTENSIONS = new Set([...EDITABLE_EXTENSIONS, ...RAW_EXTENSIONS])
