/**
 * Scales a bitmap down so its long edge is at most `maxDim` (never up), using the browser's own resampler, which
 * runs off the main thread. The input is closed when a new bitmap is returned.
 * @param bitmap - The decoded image.
 * @param maxDim - Longest side allowed (omit to keep the size).
 * @returns The scaled bitmap, or the input when it already fits.
 */
export async function fitBitmap(bitmap: ImageBitmap, maxDim?: number): Promise<ImageBitmap> {
  if (!maxDim) return bitmap
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height))
  if (scale >= 1) return bitmap
  const resized = await createImageBitmap(bitmap, {
    resizeWidth: Math.max(1, Math.round(bitmap.width * scale)),
    resizeHeight: Math.max(1, Math.round(bitmap.height * scale)),
    resizeQuality: "high"
  })
  bitmap.close()
  return resized
}
