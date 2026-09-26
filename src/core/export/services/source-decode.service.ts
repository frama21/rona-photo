import { SOURCE_TILE } from "@/core/export/constants/export-profile.constant"
import { openSourceTileCache, type SourceTileCache } from "./source-tile-cache.service"
import type { DecodedSource, PhotoExportJob } from "@/core/export/types/export-job.types"

/**
 * Copies a decoded bitmap into an RGBA8 tile cache one 1024-row strip at a time (the strip canvas stays under
 * Safari's canvas-area limit for any width up to 16384), then closes the bitmap.
 * @param bitmap - The decoded image.
 * @param init - Cache placement and budget.
 * @returns The filled cache.
 */
async function bitmapIntoCache(
  bitmap: ImageBitmap,
  init: { jobId: string; imageId: string; memoryBudgetBytes: number }
): Promise<SourceTileCache> {
  const { width, height } = bitmap
  const cache = await openSourceTileCache({ ...init, width, height, bytesPerPixel: 4 })
  try {
    const strip = new OffscreenCanvas(width, Math.min(SOURCE_TILE, height))
    const ctx = strip.getContext("2d", { willReadFrequently: true })!
    for (let s = 0; s * SOURCE_TILE < height; s++) {
      const rows = Math.min(SOURCE_TILE, height - s * SOURCE_TILE)
      ctx.clearRect(0, 0, width, strip.height)
      ctx.drawImage(bitmap, 0, -s * SOURCE_TILE)
      await cache.writeStrip(s, new Uint8Array(ctx.getImageData(0, 0, width, rows).data.buffer))
    }
    strip.width = strip.height = 0
    return cache
  } catch (err) {
    await cache.dispose()
    throw err
  } finally {
    bitmap.close()
  }
}

/**
 * Decodes a photo's source straight into its tile cache. RAW goes through LibRaw (worker terminated right after),
 * then rows are converted to half-float strips and LibRaw's buffer is dropped before rendering starts; when LibRaw
 * cannot run here, the camera's embedded preview is used instead (and reported). Other formats decode to a bitmap
 * (EXIF orientation applied) that is copied in strip by strip.
 * @param job - The photo.
 * @param memoryBudgetBytes - Budget for the in-memory cache fallback.
 * @returns The cached source.
 */
export async function decodeIntoCache(job: PhotoExportJob, memoryBudgetBytes: number): Promise<DecodedSource> {
  const init = { jobId: job.jobId, imageId: job.imageId, memoryBudgetBytes }
  const file = new File([job.source], job.sourceName, { type: job.source.type })
  if (job.sourceFormat === "enhanced-dng") {
    const { decodeEnhancedDng } = await import("@/core/codecs/decode/services/decode-image.service")
    return {
      cache: await bitmapIntoCache(await decodeEnhancedDng(job.source), init),
      kind: "rgba8",
      fromEmbeddedPreview: false
    }
  }
  if (job.sourceFormat === "raw") {
    const raw = await import("@/core/codecs/decode/services/raw-decoder.service")
    if (raw.canDecodeRaw()) {
      try {
        const decoded = await raw.decodeRawPixels(file)
        const { color } = decoded
        const { width, height, colors } = decoded.pixels
        const cache = await openSourceTileCache({ ...init, width, height, bytesPerPixel: 8 })
        try {
          const { linearRowsToHalf } = await import("@/core/color/helpers/linear-image.helper")
          const { buildLibRawLinearLut, createHalfEncoder } =
            await import("@/core/color/helpers/raw-transfer.helper")
          const lut = buildLibRawLinearLut()
          const toHalf = createHalfEncoder()
          const strip = new Uint16Array(width * SOURCE_TILE * 4)
          for (let s = 0; s * SOURCE_TILE < height; s++) {
            const rows = Math.min(SOURCE_TILE, height - s * SOURCE_TILE)
            linearRowsToHalf(decoded.pixels.data, width, colors, lut, s * SOURCE_TILE, rows, strip, toHalf)
            await cache.writeStrip(s, new Uint8Array(strip.buffer, 0, width * rows * 8))
          }
          decoded.pixels.data = new Uint16Array(0) // drop LibRaw's buffer before rendering
          return { cache, kind: "linear", color, fromEmbeddedPreview: false }
        } catch (err) {
          await cache.dispose()
          throw err
        }
      } catch (err) {
        if ((err as Error).name === "ExportStorageError") throw err
        // LibRaw crashed (often out of memory on a phone): fall through to the embedded preview.
      }
    }
    const { decodeEmbeddedPreview } = await import("@/core/codecs/decode/helpers/embedded-preview.helper")
    const { extractExif } = await import("@/core/codecs/exif/helpers/extract-exif.helper")
    const orientation = (await extractExif(file).catch(() => undefined))?.orientation
    const bitmap = await decodeEmbeddedPreview(await job.source.arrayBuffer(), orientation)
    return { cache: await bitmapIntoCache(bitmap, init), kind: "rgba8", fromEmbeddedPreview: true }
  }
  if (job.source.type === "image/jpeg" || /\.jpe?g$/i.test(job.sourceName)) {
    // Streamed straight into the cache when libjpeg decodes it to the same pixels as the browser would.
    const { streamJpegIntoCache } = await import("./jpeg-source.service")
    const { extractExif } = await import("@/core/codecs/exif/helpers/extract-exif.helper")
    const orientation = (await extractExif(file).catch(() => undefined))?.orientation ?? 1
    const cache = await streamJpegIntoCache(job.source, orientation, (width, height) =>
      openSourceTileCache({ ...init, width, height, bytesPerPixel: 4 })
    ).catch(() => null)
    if (cache) return { cache, kind: "rgba8", fromEmbeddedPreview: false }
  }
  const { decodeImageFile } = await import("@/core/codecs/decode/services/decode-image.service")
  const { bitmap } = await decodeImageFile(file, "full")
  return { cache: await bitmapIntoCache(bitmap, init), kind: "rgba8", fromEmbeddedPreview: false }
}
