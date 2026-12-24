/**
 * The camera's JPEG of a RAW, read from the start of the file without LibRaw: enough to rebuild the previews of a photo
 * that is already in the catalog (ADR-0027). Anything doubtful gives null and the caller decodes through LibRaw.
 */
import {
  HEAD_PREVIEW_EXTENSIONS,
  PREVIEW_ASPECT_TOLERANCE,
  PREVIEW_HEAD_BYTES
} from "@/core/codecs/decode/constants"
import { extractExif } from "@/core/codecs/exif/helpers"
import { fileExtension, fitBitmap } from "../helpers"

/**
 * An EXIF segment that holds only an orientation, with the JPEG start marker before it.
 * @param orientation - The EXIF orientation (1-8).
 * @returns The bytes that replace a JPEG's first two.
 */
function orientationHeader(orientation: number): Uint8Array<ArrayBuffer> {
  // SOI, APP1 (34 bytes), "Exif", big-endian TIFF with one entry: 0x0112, SHORT, 1 value.
  return new Uint8Array([
    ...[0xff, 0xd8, 0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0],
    ...[0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1],
    ...[0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0],
    ...[0, 0, 0, 0]
  ])
}

/**
 * The long edge a JPEG's header announces. Only marker segments are walked, never picture data.
 * @param b - The bytes.
 * @param start - Offset of the start marker.
 * @returns The long edge in pixels, or 0 when this is no JPEG a browser decodes.
 */
function jpegLongEdge(b: Uint8Array, start: number): number {
  for (let p = start + 2; p + 8 < b.length && b[p] === 0xff; p += 2 + ((b[p + 2] << 8) | b[p + 3])) {
    const marker = b[p + 1]
    // SOF0-SOF2 (baseline, extended, progressive). SOF3 is lossless: raw data, not a preview.
    if (marker >= 0xc0 && marker <= 0xc2) return Math.max((b[p + 5] << 8) | b[p + 6], (b[p + 7] << 8) | b[p + 8])
    if (marker === 0xc3 || marker === 0xda || marker === 0xd9) return 0
  }
  return 0
}

/**
 * Finds the first embedded JPEG that is large enough.
 * @param b - The start of the RAW.
 * @param minEdge - The long edge it must have.
 * @returns Its offset, or -1.
 */
function findPreview(b: Uint8Array, minEdge: number): number {
  for (let i = b.indexOf(0xff); i >= 0; i = b.indexOf(0xff, i + 1))
    if (b[i + 1] === 0xd8 && b[i + 2] === 0xff && jpegLongEdge(b, i) >= minEdge) return i
  return -1
}

/**
 * The JPEG as LibRaw hands it out: with its own EXIF when it has one, else with the RAW's orientation written in, so the
 * browser turns it while decoding, off the main thread. It runs to the end of the file: decoders stop at its end marker.
 * @param file - The RAW file.
 * @param head - Its first bytes.
 * @param start - Offset of the JPEG.
 * @returns The picture to decode, or null when nothing says which way up it is.
 */
async function orientedJpeg(file: File, head: Uint8Array<ArrayBuffer>, start: number): Promise<Blob | null> {
  const type = "image/jpeg"
  if (String.fromCharCode(...head.subarray(start + 6, start + 10)) === "Exif")
    return file.slice(start, file.size, type)
  const { orientation } = await extractExif(new File([head], file.name))
  if (!orientation || orientation > 8) return null
  return new Blob([orientationHeader(orientation), file.slice(start + 2)], { type })
}

/**
 * Reads a RAW's camera JPEG from the start of the file.
 * @param file - The RAW file.
 * @param size - The photo's upright size, as recorded when it was imported.
 * @param size.width - Its width.
 * @param size.height - Its height.
 * @param maxDim - Long edge of the result.
 * @returns The upright picture, or null when there is none that is surely the photo's and large enough.
 */
export async function decodeHeadPreview(
  file: File,
  size: { width: number; height: number },
  maxDim: number
): Promise<ImageBitmap | null> {
  if (!HEAD_PREVIEW_EXTENSIONS.has(fileExtension(file.name))) return null
  const head = new Uint8Array(await file.slice(0, PREVIEW_HEAD_BYTES).arrayBuffer())
  const start = findPreview(head, maxDim)
  const blob = start < 0 ? null : await orientedJpeg(file, head, start)
  const bitmap = blob && (await createImageBitmap(blob).catch(() => null))
  if (!bitmap) return null
  // Another shape: not this photo, or turned the wrong way.
  const aspect = (bitmap.width * size.height) / (bitmap.height * size.width)
  const fitted =
    Math.abs(aspect - 1) <= PREVIEW_ASPECT_TOLERANCE ? await fitBitmap(bitmap, maxDim).catch(() => null) : null
  if (!fitted) bitmap.close()
  return fitted
}
