/**
 * The high-precision side of `decodeImageFile`: TIFF, HEIF, JPEG XL and JPEG 2000. Cheap header checks run here; the
 * decoding and pixel work run in a codec worker, one heavy decode at a time.
 */

import type { DecodeOptions, DecodeResult, DisplayDecode, RasterFormat } from "@/core/codecs/decode/types"
import { mayBeHighBitHeif } from "../helpers"
import { runCodecJob } from "./codec-worker-client.service"
import { enqueueDecode } from "./decode-queue.service"

/**
 * The browser's own decode, or null when it cannot read the file.
 * @param file - The image file.
 * @returns The result, 8-bit.
 */
async function nativeDecode(file: File): Promise<DecodeResult | null> {
  try {
    const bitmap = await createImageBitmap(file)
    return { bitmap, width: bitmap.width, height: bitmap.height }
  } catch {
    return null
  }
}

/**
 * Whether the file can gain anything from a raster decoder, from its header alone.
 * @param buffer - The file's bytes.
 * @param format - The format.
 * @param asStored - A TIFF keeps the look it was imported with.
 * @returns False for an 8-bit HEIF, or an 8-bit TIFF with nothing to apply.
 */
async function worthDecoding(buffer: ArrayBuffer, format: RasterFormat, asStored?: boolean): Promise<boolean> {
  if (format === "heif") return mayBeHighBitHeif(new Uint8Array(buffer))
  if (format === "tiff") return (await import("./tiff-decoder.service")).tiffNeedsRaster(buffer, asStored)
  return true
}

/**
 * The decode result of a worker's answer.
 * @param decode - The answer.
 * @returns The 8-bit bitmap, with the display image when the file has more than 8 bits.
 */
async function toResult(decode: DisplayDecode): Promise<DecodeResult> {
  const { image, rgba, bits, fullWidth, fullHeight } = decode
  const bitmap = await createImageBitmap(new ImageData(rgba, image.width, image.height))
  return {
    bitmap,
    width: image.width,
    height: image.height,
    fullWidth,
    fullHeight,
    ...(bits > 8 ? { display: image } : {})
  }
}

/**
 * Decodes a file through RONA's high-precision path.
 * @param file - The image file.
 * @param format - Its raster format.
 * @param quality - For a JPEG XL import, the browser's own decoder is tried first: only a preview is needed.
 * @param maxDim - Longest side of the result (omit for full size).
 * @param opts - Cancellation and priority.
 * @returns The result, or null to decode the file as before (8-bit, or nothing here could read it).
 */
export async function decodeDisplayImage(
  file: File,
  format: RasterFormat,
  quality: "import" | "full",
  maxDim?: number,
  opts: DecodeOptions = {}
): Promise<DecodeResult | null> {
  if (format === "jxl" && quality === "import") {
    const native = await nativeDecode(file)
    if (native) return native
  }
  try {
    const buffer = await file.arrayBuffer()
    const { asStored } = opts
    if (!(await worthDecoding(buffer, format, asStored))) return null
    const reply = await enqueueDecode(
      signal => runCodecJob({ type: "decode", buffer, format, maxDim, asStored }, signal),
      opts
    )
    if (reply.type !== "display") return null
    // A colour space not understood here (a lookup-table profile): the browser's 8-bit decode knows better.
    return (reply.decode.knownColor ? null : await nativeDecode(file)) ?? (await toResult(reply.decode))
  } catch (err) {
    if ((err as Error)?.name === "AbortError") throw err // superseded, not broken: no fallback to run
    console.warn(`RONA: "${file.name}" is decoded at 8 bits - ${(err as Error).message}`)
    return null
  }
}
