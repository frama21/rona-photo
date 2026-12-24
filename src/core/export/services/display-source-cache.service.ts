/**
 * A TIFF, HEIF, JPEG XL or JPEG 2000 decoded straight into the export's source cache, strip by strip: the full-size
 * float image never exists in one piece.
 */

import { decodeRaster } from "@/core/codecs/decode/services"
import { rasterReader, readHalfRows } from "@/core/codecs/decode/helpers"
import type { Raster, RasterFormat } from "@/core/codecs/decode/types"
import { displayToRgba8 } from "@/core/color/helpers"
import { SOURCE_TILE } from "@/core/export/constants"
import type { SourceTileCacheInit } from "@/core/export/types"
import { openSourceTileCache, type SourceTileCache } from "./source-tile-cache.service"

/**
 * Decodes into a cache of display values: half floats, or bytes for an 8-bit file.
 * @param source - The original file.
 * @param format - Its raster format.
 * @param init - Cache placement and budget.
 * @param asStored - A TIFF keeps the look it was imported with.
 * @returns The filled cache, or null when the file is to be decoded to a bitmap instead (not decodable here, or in a
 * colour space the browser's decoder knows better).
 */
export async function displayIntoCache(
  source: Blob,
  format: RasterFormat,
  init: Pick<SourceTileCacheInit, "jobId" | "imageId" | "memoryBudgetBytes">,
  asStored?: boolean
): Promise<SourceTileCache | null> {
  let raster: Raster
  try {
    const decoded = await decodeRaster(await source.arrayBuffer(), format, undefined, asStored)
    if (!decoded || decoded.raster.color === undefined) return null
    raster = decoded.raster
  } catch {
    return null
  }
  const reader = rasterReader(raster)
  const { width, height } = reader
  const bytesPerPixel = raster.bits > 8 ? 8 : 4
  const cache = await openSourceTileCache({ ...init, width, height, bytesPerPixel })
  try {
    const half = new Uint16Array(width * Math.min(SOURCE_TILE, height) * 4)
    for (let s = 0; s * SOURCE_TILE < height; s++) {
      const rows = Math.min(SOURCE_TILE, height - s * SOURCE_TILE)
      readHalfRows(reader, s * SOURCE_TILE, rows, half)
      const strip = half.subarray(0, width * rows * 4)
      const values = bytesPerPixel === 8 ? strip : displayToRgba8({ data: strip })
      await cache.writeStrip(s, new Uint8Array(values.buffer, 0, width * rows * bytesPerPixel))
    }
    return cache
  } catch (err) {
    await cache.dispose()
    throw err
  }
}
