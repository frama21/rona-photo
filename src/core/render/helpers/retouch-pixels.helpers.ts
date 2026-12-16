/**
 * The pixel maths of spot removal (PRD L3.6): red-eye correction and the Poisson seamless clone. Pure buffers, shared
 * by the 8-bit bake (`applyRetouch`) and the linear RAW bake (`applyRetouchLinear`).
 */

import type { PixelBlock, RedEyeRegion } from "@/core/render/types"
import { RED_EYE_DARKEN, RED_EYE_FULL, RED_EYE_THRESHOLD } from "@/core/render/constants"

/**
 * Red-eye removal (PRD L3.6), in place on `img`. The circle says *where* to
 * look; which pixels are actually a red pupil is detected per-pixel, so the
 * ring only has to be in the neighbourhood of the eye rather than traced onto
 * it — that is the "auto-detect" half of the requirement.
 *
 * A flash pupil is the one thing in a face where red overwhelms green and blue,
 * so `red - max(green, blue)` isolates it from skin and iris. Matching pixels
 * collapse toward a darkened grey built from their own green/blue — the catch
 * light stays put, because a white specular highlight scores no redness at all.
 * @param img - The pixels around the eye (mutated).
 * @param region - The circle, feather and opacity.
 */
export function correctRedEyePixels(img: PixelBlock, region: RedEyeRegion): void {
  const { centerX, centerY, radius, feather, opacity } = region
  const { data, width, height } = img
  const inner = radius * (1 - Math.max(feather / 100, 0.05))

  const x0 = Math.max(0, Math.floor(centerX - radius))
  const y0 = Math.max(0, Math.floor(centerY - radius))
  const x1 = Math.min(width, Math.ceil(centerX + radius))
  const y1 = Math.min(height, Math.ceil(centerY + radius))

  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const dist = Math.hypot(x + 0.5 - centerX, y + 0.5 - centerY)
      if (dist > radius) continue

      const i = (y * width + x) * 4
      const r = data[i]
      const g = data[i + 1]
      const b = data[i + 2]

      const redness = (r - Math.max(g, b)) / 255
      if (redness <= RED_EYE_THRESHOLD) continue

      // Ramp with redness so the pupil's edge blends into the iris, and with
      // the circle's own feather so the patch has no hard rim.
      const edge = dist <= inner ? 1 : Math.max(0, 1 - (dist - inner) / Math.max(radius - inner, 1e-6))
      const detected = Math.min(1, (redness - RED_EYE_THRESHOLD) / (RED_EYE_FULL - RED_EYE_THRESHOLD))
      const strength = detected * edge * (opacity / 100)
      const neutral = (g + b) * 0.5 * RED_EYE_DARKEN

      data[i] = r + (neutral - r) * strength
      data[i + 1] = g + (neutral - g) * strength
      data[i + 2] = b + (neutral - b) * strength
    }
  }
}

/**
 * The Poisson interior: pixels (excluding the 1-px border) whose centre lies within `inner` of the block centre.
 * @param width - Block width.
 * @param height - Block height.
 * @param inner - Interior radius.
 * @returns 1 for interior pixels, else 0.
 */
function circularInterior(width: number, height: number, inner: number): Uint8Array {
  const cx = width / 2
  const cy = height / 2
  const interior = new Uint8Array(width * height)
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const dx = x + 0.5 - cx
      const dy = y + 0.5 - cy
      if (dx * dx + dy * dy <= inner * inner) interior[y * width + x] = 1
    }
  }
  return interior
}

/**
 * One Gauss-Seidel sweep over the interior: each pixel takes its neighbours' mean plus the donor's Laplacian.
 * @param f - The solution (RGB floats), updated in place.
 * @param g - The donor (RGBA).
 * @param interior - Interior flags.
 * @param width - Block width.
 * @param height - Block height.
 */
function relaxInterior(
  f: Float32Array,
  g: PixelBlock["data"],
  interior: Uint8Array,
  width: number,
  height: number
): void {
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const p = y * width + x
      if (!interior[p]) continue
      const pl = p - 1
      const pr = p + 1
      const pu = p - width
      const pd = p + width
      for (let ch = 0; ch < 3; ch++) {
        const gp = g[p * 4 + ch]
        const lap = 4 * gp - g[pl * 4 + ch] - g[pr * 4 + ch] - g[pu * 4 + ch] - g[pd * 4 + ch]
        f[p * 3 + ch] = (f[pl * 3 + ch] + f[pr * 3 + ch] + f[pu * 3 + ch] + f[pd * 3 + ch] + lap) * 0.25
      }
    }
  }
}

/**
 * Gradient-domain (Poisson) seamless clone of a donor `patch` into `dest` over a
 * circular interior, in place on `patch` (PRD L3.6 heal). Interior pixels take
 * the donor's gradients (its Laplacian) with the boundary pinned to `dest`, so a
 * heal that straddles a tonal ramp no longer leaves the donor disc's seam that a
 * single constant mean-colour offset can't hide. Pure ImageData → unit-testable.
 * Solved with Gauss-Seidel; `iters` trades convergence for main-thread cost.
 * @param patch - The donor pixels (mutated into the result).
 * @param dest - The destination pixels (fixed boundary).
 * @param radius - Radius of the circular interior.
 * @param iters - Solver iterations.
 * @param max - Largest value a channel may take (255 for bytes; the float headroom for linear RAW).
 */
export function poissonBlend(patch: PixelBlock, dest: PixelBlock, radius: number, iters: number, max = 255): void {
  const { width, height } = patch
  const g = patch.data // donor (its gradients drive the interior)
  const dst = dest.data // destination (fixed boundary)
  const interior = circularInterior(width, height, radius * 0.92)

  // f starts at dest everywhere; only interior pixels are relaxed, so exterior
  // neighbours read as the pinned dest boundary throughout.
  const f = new Float32Array(width * height * 3)
  for (let p = 0; p < width * height; p++) {
    f[p * 3] = dst[p * 4]
    f[p * 3 + 1] = dst[p * 4 + 1]
    f[p * 3 + 2] = dst[p * 4 + 2]
  }

  for (let it = 0; it < iters; it++) relaxInterior(f, g, interior, width, height)

  for (let p = 0; p < width * height; p++) {
    if (interior[p]) {
      g[p * 4] = Math.min(Math.max(f[p * 3], 0), max)
      g[p * 4 + 1] = Math.min(Math.max(f[p * 3 + 1], 0), max)
      g[p * 4 + 2] = Math.min(Math.max(f[p * 3 + 2], 0), max)
    } else {
      // Outside the interior the patch is the dest itself, so the composite is a
      // no-op there and the seam vanishes.
      g[p * 4] = dst[p * 4]
      g[p * 4 + 1] = dst[p * 4 + 1]
      g[p * 4 + 2] = dst[p * 4 + 2]
    }
  }
}
