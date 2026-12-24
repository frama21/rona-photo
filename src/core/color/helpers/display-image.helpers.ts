/** Recognising and showing a {@link DisplayImage}. React-free and worker-safe. */

import type { DisplayImage } from "@/core/color/types"
import { buildHalfToFloatTable } from "./raw-transfer.helpers"

/**
 * Whether a renderer source is a high-precision display image.
 * @param source - The source.
 * @returns True for a display image.
 */
export function isDisplayImage(source: unknown): source is DisplayImage {
  return typeof source === "object" && source !== null && (source as { kind?: unknown }).kind === "display"
}

/**
 * The 8-bit rendering of a display image (bitmaps: CPU fallback, AI masks, Auto) as RGBA, what `ImageData` takes.
 * @param img - The image, or just its half-float RGBA bits; opaque, as every DisplayImage is.
 * @returns RGBA8 pixels.
 */
export function displayToRgba8(img: Pick<DisplayImage, "data">): Uint8ClampedArray<ArrayBuffer> {
  const value = buildHalfToFloatTable()
  const out = new Uint8ClampedArray(img.data.length)
  for (let i = 0; i < out.length; i += 4) {
    out[i] = Math.round(value[img.data[i]] * 255)
    out[i + 1] = Math.round(value[img.data[i + 1]] * 255)
    out[i + 2] = Math.round(value[img.data[i + 2]] * 255)
    out[i + 3] = Math.round(value[img.data[i + 3]] * 255)
  }
  return out
}
