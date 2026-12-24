/**
 * One door to the raster decoders, each loaded only when its format appears. Runs in the codec worker (previews) and
 * in the export worker (full size).
 */

import type { Raster, RasterFormat } from "@/core/codecs/decode/types"

/**
 * Decodes a file to its decoder's own samples.
 * @param buffer - The file's bytes.
 * @param format - Which decoder.
 * @param maxDim - Longest side the caller needs; only JPEG 2000 can decode less than the whole.
 * @param asStored - A TIFF keeps the look it was imported with.
 * @returns The raster and the full (stored) size of its pixels in display orientation, or null when a TIFF or HEIF has
 * nothing this path adds over the 8-bit one. Throws for a file that cannot be decoded.
 */
export async function decodeRaster(
  buffer: ArrayBuffer,
  format: RasterFormat,
  maxDim?: number,
  asStored?: boolean
): Promise<{ raster: Raster; fullWidth: number; fullHeight: number } | null> {
  if (format === "jp2") return (await import("./jp2-decoder.service")).jp2Raster(new Uint8Array(buffer), maxDim)
  let raster: Raster | null
  if (format === "tiff") raster = await (await import("./tiff-decoder.service")).tiffRaster(buffer, asStored)
  else if (format === "heif")
    raster = await (await import("./heic-decoder.service")).heifRaster(new Uint8Array(buffer))
  else raster = await (await import("./jxl-decoder.service")).jxlRaster(new Uint8Array(buffer))
  if (!raster) return null
  const turned = raster.orientation >= 5
  return {
    raster,
    fullWidth: turned ? raster.height : raster.width,
    fullHeight: turned ? raster.width : raster.height
  }
}
