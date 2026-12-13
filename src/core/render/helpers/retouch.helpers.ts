/**
 * Spot removal: clone stamp & content-aware-ish healing (PRD L3.6).
 * Spots are baked into a patched copy of the source bitmap before the GPU
 * pipeline runs, mirroring how Lightroom pre-composites spot removal.
 */

import type { RetouchSpot } from "@/shared/entities/edit-settings"
import { makeCanvas } from "@/core/helpers"
import type { Ctx2D, PixelBlock, RedEyeRegion, RetouchFrame } from "@/core/render/types/retouch.types"
import { RED_EYE_THRESHOLD, RED_EYE_FULL, RED_EYE_DARKEN } from "@/core/render/constants/retouch.constants"

/**
 * Average RGB of a canvas region (small regions only).
 * @param ctx - The 2D context.
 * @param x - Left edge in pixels.
 * @param y - Top edge in pixels.
 * @param size - Side length in pixels.
 * @returns Mean red, green and blue.
 */
function meanColor(ctx: Ctx2D, x: number, y: number, size: number): [number, number, number] {
  const sx = Math.max(0, Math.round(x))
  const sy = Math.max(0, Math.round(y))
  const s = Math.max(1, Math.round(size))
  const img = ctx.getImageData(sx, sy, s, s)
  let r = 0,
    g = 0,
    b = 0
  const n = img.data.length / 4
  for (let i = 0; i < img.data.length; i += 4) {
    r += img.data[i]
    g += img.data[i + 1]
    b += img.data[i + 2]
  }
  return [r / n, g / n, b / n]
}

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
 * Clamps to the 0-255 byte range.
 * @param v - The value.
 * @returns The clamped value.
 */
function clamp255(v: number): number {
  if (v < 0) return 0
  if (v > 255) return 255
  return v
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

/**
 * Reads the circle's bounding box off the canvas, corrects it, writes it back.
 * @param ctx - The 2D context.
 * @param region - The red-eye circle.
 * @param canvasWidth - Canvas width in pixels.
 * @param canvasHeight - Canvas height in pixels.
 */
function applyRedEye(ctx: Ctx2D, region: RedEyeRegion, canvasWidth: number, canvasHeight: number): void {
  const { centerX, centerY, radius } = region
  const x0 = Math.max(0, Math.floor(centerX - radius))
  const y0 = Math.max(0, Math.floor(centerY - radius))
  const w = Math.min(canvasWidth, Math.ceil(centerX + radius)) - x0
  const h = Math.min(canvasHeight, Math.ceil(centerY + radius)) - y0
  if (w <= 0 || h <= 0) return

  const img = ctx.getImageData(x0, y0, w, h)
  // The patch is its own coordinate space — re-center the circle inside it.
  correctRedEyePixels(img, { ...region, centerX: centerX - x0, centerY: centerY - y0 })
  ctx.putImageData(img, x0, y0)
}

/**
 * Returns a canvas with all retouch spots applied, or the original source
 * when there are no spots.
 * Spot geometry is relative to the full image; `frame` says where `source` sits in it, so the export can bake spots
 * into a region holding everything the spot reads (see `spotRegion`) with the exact full-image result.
 * @param source - The photo, or a region of it.
 * @param spots - Heal, clone and red-eye spots.
 * @param frameArg - The region's offset and the full image size (defaults to the whole image).
 * @returns The retouched canvas, or the source.
 */
export function applyRetouch(
  source: ImageBitmap | HTMLCanvasElement | OffscreenCanvas,
  spots: RetouchSpot[],
  frameArg?: RetouchFrame
): ImageBitmap | HTMLCanvasElement | OffscreenCanvas {
  if (spots.length === 0) return source
  const frame = frameArg ?? { x: 0, y: 0, width: source.width, height: source.height }

  const out = makeCanvas(source.width, source.height)
  const ctx = out.getContext("2d") as Ctx2D
  ctx.drawImage(source, 0, 0)
  const { width, height } = frame

  for (const spot of spots) {
    const radius = Math.max(spot.radius * width, 2)
    const d = radius * 2
    // Positions in the region's own pixels.
    const srcX = spot.srcX * width - frame.x
    const srcY = spot.srcY * height - frame.y
    const dstX = spot.dstX * width - frame.x
    const dstY = spot.dstY * height - frame.y

    // Red-eye works in place on the destination circle — there is no donor
    // region to copy from, so it never builds a patch.
    if (spot.mode === "redeye") {
      applyRedEye(
        ctx,
        {
          centerX: dstX,
          centerY: dstY,
          radius,
          feather: spot.feather,
          opacity: spot.opacity
        },
        out.width,
        out.height
      )
      continue
    }

    // Build the patch: source pixels under a feathered circular alpha mask
    const patch = makeCanvas(Math.ceil(d), Math.ceil(d))
    const pctx = patch.getContext("2d") as Ctx2D
    pctx.drawImage(out, srcX - radius, srcY - radius, d, d, 0, 0, d, d)

    // Heal mode: gradient-domain (Poisson) seamless clone so the donor matches
    // the destination across tonal ramps. Large spots fall back to the cheap
    // constant mean-colour offset to keep the main-thread bake responsive.
    if (spot.mode === "heal") {
      const dsize = Math.ceil(d)
      const POISSON_MAX = 320
      // Poisson needs the full donor + dest disc on-canvas; off-canvas reads come
      // back transparent-black and would pin the boundary to black (dark smear).
      /**
       * Whether a circle at this centre lies fully inside the canvas.
       * @param cx - Centre x in pixels.
       * @param cy - Centre y in pixels.
       * @returns True when it fits.
       */
      const onCanvas = (cx: number, cy: number): boolean =>
        cx + frame.x - radius >= 0 &&
        cy + frame.y - radius >= 0 &&
        cx + frame.x + radius <= width &&
        cy + frame.y + radius <= height
      if (dsize <= POISSON_MAX && onCanvas(dstX, dstY) && onCanvas(srcX, srcY)) {
        const destCanvas = makeCanvas(dsize, dsize)
        const dctx = destCanvas.getContext("2d") as Ctx2D
        dctx.drawImage(out, dstX - radius, dstY - radius, d, d, 0, 0, dsize, dsize)
        const donor = pctx.getImageData(0, 0, dsize, dsize)
        const dest = dctx.getImageData(0, 0, dsize, dsize)
        poissonBlend(donor, dest, radius, Math.min(400, Math.max(60, dsize)))
        pctx.putImageData(donor, 0, 0)
      } else {
        const [sr, sg, sb] = meanColor(ctx as Ctx2D, srcX - radius, srcY - radius, d)
        const [dr, dg, db] = meanColor(ctx as Ctx2D, dstX - radius, dstY - radius, d)
        const img = pctx.getImageData(0, 0, dsize, dsize)
        const offR = dr - sr
        const offG = dg - sg
        const offB = db - sb
        for (let i = 0; i < img.data.length; i += 4) {
          img.data[i] = clamp255(img.data[i] + offR)
          img.data[i + 1] = clamp255(img.data[i + 1] + offG)
          img.data[i + 2] = clamp255(img.data[i + 2] + offB)
        }
        pctx.putImageData(img, 0, 0)
      }
    }

    // Feathered circular mask
    const feather = Math.max(spot.feather / 100, 0.05)
    const gradient = pctx.createRadialGradient(radius, radius, radius * (1 - feather), radius, radius, radius)
    gradient.addColorStop(0, "rgba(0,0,0,1)")
    gradient.addColorStop(1, "rgba(0,0,0,0)")
    pctx.globalCompositeOperation = "destination-in"
    pctx.fillStyle = gradient
    pctx.fillRect(0, 0, d, d)
    pctx.globalCompositeOperation = "source-over"

    ctx.globalAlpha = spot.opacity / 100
    ctx.drawImage(patch, dstX - radius, dstY - radius)
    ctx.globalAlpha = 1
  }
  return out
}
