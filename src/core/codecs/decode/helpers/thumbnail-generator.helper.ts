/** Multi-size thumbnail/preview generation (TDD §7.3, PRD FR-CAT-002). */
import { makeCanvas } from "@/core/helpers"

export interface ThumbnailResult {
  name: string
  blob: Blob
  width: number
  height: number
}

/**
 * Encodes a canvas as JPEG.
 * @param canvas - The canvas.
 * @param quality - JPEG quality, 0-1.
 * @returns The JPEG blob.
 */
async function canvasToBlob(canvas: OffscreenCanvas | HTMLCanvasElement, quality: number): Promise<Blob> {
  if ("convertToBlob" in canvas) {
    return canvas.convertToBlob({ type: "image/jpeg", quality })
  }
  return new Promise((resolve, reject) => {
    ;(canvas as HTMLCanvasElement).toBlob(
      blob => (blob ? resolve(blob) : reject(new Error("toBlob failed"))),
      "image/jpeg",
      quality
    )
  })
}

/**
 * Downscales an image to each thumbnail size and encodes it as JPEG.
 * @param source - The decoded image.
 * @param sizes - Name and maximum dimension of each thumbnail.
 * @param quality - JPEG quality, 0-1.
 * @returns One blob per size.
 */
export async function generateThumbnails(
  source: ImageBitmap,
  sizes: ReadonlyArray<{ name: string; maxDimension: number }>,
  quality = 0.85
): Promise<ThumbnailResult[]> {
  const results: ThumbnailResult[] = []
  // Generate from largest to smallest, downscaling progressively for quality
  const sorted = [...sizes].sort((a, b) => b.maxDimension - a.maxDimension)
  let current: ImageBitmap | OffscreenCanvas | HTMLCanvasElement = source

  for (const size of sorted) {
    const scale = Math.min(1, size.maxDimension / Math.max(source.width, source.height))
    const width = Math.max(1, Math.round(source.width * scale))
    const height = Math.max(1, Math.round(source.height * scale))
    const canvas = makeCanvas(width, height)
    const ctx = canvas.getContext("2d", { alpha: false }) as
      CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = "high"
    ctx.drawImage(current, 0, 0, width, height)
    results.push({ name: size.name, blob: await canvasToBlob(canvas, quality), width, height })
    current = canvas
  }
  return results
}
