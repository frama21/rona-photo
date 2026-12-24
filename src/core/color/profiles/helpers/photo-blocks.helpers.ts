/**
 * The pixel side of the photo match (ADR-0032): block averages of the linear image and of the preview, then the fit.
 * Worker-safe: the photo-match worker runs it, and the main thread does when there is no worker.
 */

import { buildHalfToFloatTable, cameraToWorking } from "@/core/color/helpers"
import { GRID_X, GRID_Y, HIST_X, HIST_Y, SUBSAMPLE } from "@/core/color/profiles/constants"
import type { FitLinear, PhotoFitInput, PhotoMatchResult } from "@/core/color/profiles/types"
import { fitPhotoMatch } from "./photo-solve.helpers"
import { toneTargets } from "./photo-tone.helpers"

/**
 * Block-averages a linear image in the working space (linear Rec.2020, baseline exposure applied).
 * @param img - The linear image.
 * @param gx - Blocks across.
 * @param gy - Blocks down.
 * @returns Red, green, blue per block, row by row.
 */
function blockWork(img: FitLinear, gx = GRID_X, gy = GRID_Y): Float64Array {
  const half = buildHalfToFloatTable()
  const m = cameraToWorking(img.color)
  const gain = 2 ** img.color.baselineExposure
  const sum = new Float64Array(gx * gy * 3)
  const n = new Float64Array(gx * gy)
  const column = Int32Array.from({ length: img.width }, (_, x) =>
    Math.min(gx - 1, Math.floor((x * gx) / img.width))
  )
  for (let y = 0; y < img.height; y++) {
    const by = Math.min(gy - 1, Math.floor((y * gy) / img.height))
    for (let x = 0; x < img.width; x++) {
      const b = by * gx + column[x]
      const i = (y * img.width + x) * 4
      const r = half[img.data[i]] * gain
      const g = half[img.data[i + 1]] * gain
      const bl = half[img.data[i + 2]] * gain
      sum[b * 3] += m[0] * r + m[1] * g + m[2] * bl
      sum[b * 3 + 1] += m[3] * r + m[4] * g + m[5] * bl
      sum[b * 3 + 2] += m[6] * r + m[7] * g + m[8] * bl
      n[b]++
    }
  }
  for (let b = 0; b < n.length; b++) for (let c = 0; c < 3; c++) sum[b * 3 + c] /= n[b] || 1
  return sum
}

/**
 * Block-averages an sRGB image in linear light and re-encodes the mean (the same averaging the working-space blocks get).
 * @param rgba - RGBA8 pixels, `gx * sub` wide and `gy * sub` high.
 * @param gx - Blocks across.
 * @param gy - Blocks down.
 * @param sub - Pixels per block side.
 * @returns sRGB 0-255 per block, row by row.
 */
function blockSrgb(rgba: ArrayLike<number>, gx = GRID_X, gy = GRID_Y, sub = SUBSAMPLE): Float64Array {
  const w = gx * sub
  const h = gy * sub
  /**
   * An sRGB byte as linear light.
   * @param v - 0-255.
   * @returns Linear 0-1.
   */
  const lin = (v: number): number => {
    const c = v / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  /**
   * Linear light as an sRGB value.
   * @param c - Linear 0-1.
   * @returns 0-255.
   */
  const enc = (c: number): number => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)
  const sum = new Float64Array(gx * gy * 3)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const b = Math.floor(y / sub) * gx + Math.floor(x / sub)
      const i = (y * w + x) * 4
      for (let c = 0; c < 3; c++) sum[b * 3 + c] += lin(rgba[i + c])
    }
  const per = sub * sub
  for (let k = 0; k < sum.length; k++) sum[k] = enc(sum[k] / per)
  return sum
}

/**
 * Averages the image and the preview's pixels into blocks and fits them.
 * @param input - The linear image and the preview sampled at both sizes.
 * @param tick - Hands the thread back during the fit; the default slices for the main thread.
 * @returns The match, or null when it does not help.
 */
export async function fitPhotoPixels(
  input: PhotoFitInput,
  tick?: () => Promise<void>
): Promise<PhotoMatchResult | null> {
  const { linear, blocks, fine } = input
  const tone = toneTargets(blockWork(linear, HIST_X, HIST_Y), blockSrgb(fine, HIST_X, HIST_Y, 1))
  return fitPhotoMatch(blockWork(linear), blockSrgb(blocks), tone, tick)
}
