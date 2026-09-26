import { SOURCE_TILE } from "@/core/export/constants/export-profile.constant"
import { loadJpegModule } from "@/core/codecs/encode/services/streaming-jpeg.service"
import { orientStrip, orientedSize } from "@/core/export/helpers/orientation.helper"
import { isSrgbProfile, jpegIccProfile } from "@/core/export/helpers/jpeg-icc.helper"
import type { LumenJpegModule } from "@/core/codecs/encode/vendor/jpeg-turbo/lumen-jpeg.mjs"
import type { SourceTileCache } from "./source-tile-cache.service"

/**
 * Decodes a JPEG straight into a tile cache, 1024 rows at a time (libjpeg-turbo scanlines in WASM), with its EXIF
 * orientation applied — so a 48 MP JPEG never exists as one decoded bitmap. Only files the browser would decode to
 * the same pixels are streamed: baseline, not CMYK, and untagged or tagged sRGB (a Display P3 iPhone JPEG is
 * colour-managed by the browser's decoder instead). Otherwise returns null and the caller uses the browser.
 * @param blob - The JPEG.
 * @param orientation - EXIF orientation 1–8.
 * @param open - Opens the cache for the displayed size.
 * @param load - WASM module loader (tests supply the wasm bytes).
 * @returns The filled cache, or null when this file must go through the browser's decoder.
 */
export async function streamJpegIntoCache(
  blob: Blob,
  orientation: number,
  open: (width: number, height: number) => Promise<SourceTileCache>,
  load: () => Promise<LumenJpegModule> = loadJpegModule
): Promise<SourceTileCache | null> {
  const m = await load()
  const bytes = new Uint8Array(await blob.arrayBuffer())
  const icc = jpegIccProfile(bytes)
  if (icc && !isSrgbProfile(icc)) return null
  const src = m._enc_alloc(bytes.byteLength)
  let rows = 0
  try {
    m.HEAPU8.set(bytes, src)
    if (m._dec_begin(src, bytes.byteLength) !== 0) return null
    const width = m._dec_width()
    const height = m._dec_height()
    const shown = orientedSize(width, height, orientation)
    const cache = await open(shown.width, shown.height)
    try {
      rows = m._enc_alloc(width * SOURCE_TILE * 4)
      for (let y0 = 0; y0 < height; y0 += SOURCE_TILE) {
        const n = Math.min(SOURCE_TILE, height - y0)
        if (m._dec_rows(rows, n) !== n) throw new Error("jpeg: truncated scanlines")
        // A view on the heap: no WASM call runs until the cache has taken the strip.
        const strip = m.HEAPU8.subarray(rows, rows + width * n * 4)
        const placed = orientStrip(strip, width, height, y0, n, orientation)
        if (orientation >= 2 && orientation <= 8) await cache.writeRegion(placed.rect, placed.pixels)
        else await cache.writeStrip(y0 / SOURCE_TILE, strip)
      }
      return cache
    } catch (err) {
      await cache.dispose()
      throw err
    }
  } finally {
    m._dec_end()
    if (rows) m._enc_free(rows)
    m._enc_free(src)
  }
}
