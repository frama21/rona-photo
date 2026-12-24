/**
 * Spot removal: clone stamp & content-aware-ish healing (PRD L3.6).
 * Spots are baked into a patched copy of the source bitmap before the GPU
 * pipeline runs: spot removal is pre-composited.
 */

import type { RetouchSpot } from "@/core/entities/edit-settings"
import { makeCanvas } from "@/core/helpers"
import type { Ctx2D, RedEyeRegion, RetouchFrame } from "@/core/render/types"
import { correctRedEyePixels, poissonBlend } from "./retouch-pixels.helpers"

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
  // Outside the canvas reads as transparent black: averaging it would darken a spot on the right or bottom edge.
  const w = Math.max(1, Math.min(s, ctx.canvas.width - sx))
  const h = Math.max(1, Math.min(s, ctx.canvas.height - sy))
  const img = ctx.getImageData(sx, sy, w, h)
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
  const ctx = out.getContext("2d", { alpha: false }) as Ctx2D // transparency over black, as the GPU shows it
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
