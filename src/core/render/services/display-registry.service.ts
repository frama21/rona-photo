/**
 * Ties a high-precision display image to the 8-bit bitmap standing for the same photo: whoever holds the bitmap (the
 * viewer, a thumbnail render) renders from the half floats without carrying a second source around.
 */

import type { DisplayImage, LinearImage } from "@/core/color/types"
import type { RetouchSpot } from "@/core/entities/edit-settings"
import { applyRetouch, applyRetouchLinear } from "../helpers"

const displayImages = new WeakMap<object, DisplayImage>()

/**
 * Records the display image of a bitmap.
 * @param bitmap - Its 8-bit rendering, same size.
 * @param image - The display image.
 */
export function attachDisplayImage(bitmap: ImageBitmap, image: DisplayImage): void {
  displayImages.set(bitmap, image)
}

/**
 * The display image of a source.
 * @param source - A bitmap or canvas.
 * @returns The image, or undefined for an 8-bit photo.
 */
export function displayImageOf(source: object): DisplayImage | undefined {
  return displayImages.get(source)
}

/**
 * The texture source of a photo with its retouch spots baked in: the linear RAW, else the display image of the bitmap,
 * else the bitmap itself.
 * @param bitmap - The 8-bit rendering (null only for a linear RAW opened without it).
 * @param linear - The linear RAW, when the photo is one.
 * @param spots - The retouch spots.
 * @returns What the renderer uploads.
 */
export function retouchedSource(
  bitmap: ImageBitmap | HTMLCanvasElement | OffscreenCanvas | null,
  linear: LinearImage | null | undefined,
  spots: RetouchSpot[]
): ImageBitmap | HTMLCanvasElement | OffscreenCanvas | LinearImage | DisplayImage {
  const half = linear ?? (bitmap ? displayImageOf(bitmap) : undefined)
  return half ? applyRetouchLinear(half, spots) : applyRetouch(bitmap!, spots)
}
