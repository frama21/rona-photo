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
  "iiq"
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
  "heif"
])

export const IMPORTABLE_EXTENSIONS = new Set([...EDITABLE_EXTENSIONS, ...RAW_EXTENSIONS])

/**
 * Lower-case extension without the dot ("" when there is none).
 * @param name - The file name.
 * @returns The extension.
 */
export function fileExtension(name: string): string {
  const i = name.lastIndexOf(".")
  return i >= 0 ? name.slice(i + 1).toLowerCase() : ""
}
