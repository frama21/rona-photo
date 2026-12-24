/**
 * Photo match (ADR-0032): fits the default camera profile's curve, saturation and two hue sectors to the colour of the
 * photo's own camera preview (the embedded JPEG), so the real RAW decode keeps the look the user has been seeing instead
 * of jumping to the bundled profile. The tone curve is taken from the preview's luma histogram (where a pixel sits does
 * not matter, so a few pixels of misregistration and the camera's local contrast cannot sway it); colour and hue are
 * judged on coarse blocks. A preview the camera rendered in black and white is recognised as such. React-free. Only the
 * preview is drawn here; the averaging and the fit run in a worker of their own.
 */

import type { LinearImage } from "@/core/color/types"
import { GRID_X, GRID_Y, HIST_X, HIST_Y, MAX_ASPECT_DRIFT, SUBSAMPLE } from "@/core/color/profiles/constants"
import type { PhotoMatchResult } from "@/core/color/profiles/types"
import { runPhotoFit } from "@/core/color/profiles/services"
import { fitPhotoPixels } from "./photo-blocks.helpers"

/**
 * Draws a bitmap to a small canvas and reads its pixels back.
 * @param preview - The bitmap.
 * @param w - Width.
 * @param h - Height.
 * @returns RGBA8 pixels, or null without a 2D context.
 */
function sample(preview: ImageBitmap, w: number, h: number): Uint8ClampedArray | null {
  const canvas = new OffscreenCanvas(w, h)
  const ctx = canvas.getContext("2d", { alpha: false, willReadFrequently: true })
  if (!ctx) return null
  ctx.imageSmoothingQuality = "high"
  ctx.drawImage(preview, 0, 0, w, h)
  return ctx.getImageData(0, 0, w, h).data
}

/**
 * Matches a RAW's default profile to its camera preview.
 * @param linear - The decoded linear image (read, never detached).
 * @param preview - The camera's preview (the embedded JPEG import stored); read before the first await.
 * @returns The match, or null when the preview does not fit the photo or the fit does not help.
 */
export async function matchPhotoLook(linear: LinearImage, preview: ImageBitmap): Promise<PhotoMatchResult | null> {
  const drift = preview.width / preview.height / (linear.width / linear.height)
  if (Math.abs(drift - 1) > MAX_ASPECT_DRIFT) return null
  const blocks = sample(preview, GRID_X * SUBSAMPLE, GRID_Y * SUBSAMPLE)
  const fine = sample(preview, HIST_X, HIST_Y)
  if (!blocks || !fine) return null
  return runPhotoFit({ linear, blocks, fine }, fitPhotoPixels)
}
