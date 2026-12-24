/**
 * Spot removal on a half-float source, a PV2 linear RAW (ADR-0022) or a display image: the same clone / heal / red-eye
 * spots as `applyRetouch`, baked into a copy so healing keeps its float precision and highlight headroom.
 */

import type { RetouchSpot } from "@/core/entities/edit-settings"
import type { HalfImage, RawColor } from "@/core/color/types"
import type { RedEyeCodec } from "@/core/render/types"
import type { PatchPlacement, RetouchFrame } from "@/core/render/types"
import { fromHalf, linearToSrgb, toHalf } from "@/core/color/helpers/raw-transfer.helpers"
import { applyMat3, invertMat3 } from "@/core/color/helpers"
import { correctRedEyePixels, poissonBlend } from "./retouch-pixels.helpers"

/**
 * Reads a square block of linear pixels (RGBA float, alpha 1), clamping reads to the image edge.
 * @param img - The image.
 * @param x0 - Left edge.
 * @param y0 - Top edge.
 * @param size - Side length.
 * @returns The block.
 */
function readBlock(img: HalfImage, x0: number, y0: number, size: number): Float32Array {
  const out = new Float32Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    const sy = Math.min(Math.max(y0 + y, 0), img.height - 1)
    for (let x = 0; x < size; x++) {
      const sx = Math.min(Math.max(x0 + x, 0), img.width - 1)
      const s = (sy * img.width + sx) * 4
      const d = (y * size + x) * 4
      out[d] = fromHalf(img.data[s])
      out[d + 1] = fromHalf(img.data[s + 1])
      out[d + 2] = fromHalf(img.data[s + 2])
      out[d + 3] = 1
    }
  }
  return out
}

/**
 * Mean RGB of a float block.
 * @param block - RGBA floats.
 * @returns Mean red, green and blue.
 */
function meanOf(block: Float32Array): [number, number, number] {
  const n = block.length / 4
  let r = 0
  let g = 0
  let b = 0
  for (let i = 0; i < block.length; i += 4) {
    r += block[i]
    g += block[i + 1]
    b += block[i + 2]
  }
  return [r / n, g / n, b / n]
}

/**
 * A display image already holds sRGB-encoded values.
 * @returns The codec.
 */
function displayCodec(): RedEyeCodec {
  return {
    toByte: (r, g, b) => [r * 255, g * 255, b * 255],
    fromByte: (r, g, b) => [r / 255, g / 255, b / 255]
  }
}

/**
 * sRGB byte → linear.
 * @param v - The byte.
 * @returns The linear value.
 */
const byteToLinear = (v: number): number => {
  const c = v / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

/**
 * Linear camera RGB to the as-shot display rendering and back.
 * @param color - The camera colour.
 * @returns The codec, or null when the matrix cannot be inverted.
 */
function cameraCodec(color: RawColor): RedEyeCodec | null {
  const toCam = invertMat3(color.camToSrgb)
  if (!toCam) return null
  const gain = 2 ** color.baselineExposure
  return {
    toByte: (r, g, b) => {
      const rgb = applyMat3(color.camToSrgb, r * gain, g * gain, b * gain)
      return [linearToSrgb(rgb[0]) * 255, linearToSrgb(rgb[1]) * 255, linearToSrgb(rgb[2]) * 255]
    },
    fromByte: (r, g, b) => {
      const cam = applyMat3(toCam, byteToLinear(r) / gain, byteToLinear(g) / gain, byteToLinear(b) / gain)
      return [Math.max(cam[0], 0), Math.max(cam[1], 0), Math.max(cam[2], 0)]
    }
  }
}

/**
 * Red-eye on half data: the pupil is detected on the display rendering (the thresholds are tuned in display sRGB);
 * only pixels the correction changes are written back.
 * @param out - The image being retouched (mutated).
 * @param spot - The red-eye spot.
 * @param frame - Where `out` sits in the full image.
 */
function redEyeHalf(out: HalfImage, spot: RetouchSpot, frame: RetouchFrame): void {
  const { width, height, data } = out
  const radius = Math.max(spot.radius * frame.width, 2)
  const cx = spot.dstX * frame.width - frame.x
  const cy = spot.dstY * frame.height - frame.y
  const x0 = Math.max(0, Math.floor(cx - radius))
  const y0 = Math.max(0, Math.floor(cy - radius))
  const w = Math.min(width, Math.ceil(cx + radius)) - x0
  const h = Math.min(height, Math.ceil(cy + radius)) - y0
  const codec = out.kind === "linear" ? cameraCodec(out.color) : displayCodec()
  if (w <= 0 || h <= 0 || !codec) return
  const img = { data: new Uint8ClampedArray(w * h * 4), width: w, height: h }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const s = ((y0 + y) * width + x0 + x) * 4
      const rgb = codec.toByte(fromHalf(data[s]), fromHalf(data[s + 1]), fromHalf(data[s + 2]))
      const d = (y * w + x) * 4
      for (let ch = 0; ch < 3; ch++) img.data[d + ch] = Math.round(rgb[ch])
      img.data[d + 3] = 255
    }
  const before = new Uint8ClampedArray(img.data)
  correctRedEyePixels(img, {
    centerX: cx - x0,
    centerY: cy - y0,
    radius,
    feather: spot.feather,
    opacity: spot.opacity
  })
  for (let i = 0; i < w * h; i++) {
    const d = i * 4
    if (img.data[d] === before[d] && img.data[d + 1] === before[d + 1] && img.data[d + 2] === before[d + 2])
      continue
    const value = codec.fromByte(img.data[d], img.data[d + 1], img.data[d + 2])
    const s = ((y0 + Math.floor(i / w)) * width + x0 + (i % w)) * 4
    for (let ch = 0; ch < 3; ch++) data[s + ch] = toHalf(value[ch])
  }
}

/**
 * Heals a copied patch against its destination: a Poisson blend when both blocks lie inside the image (and are
 * small enough), else a mean shift.
 * @param out - The image being retouched.
 * @param patch - The source patch (modified in place).
 * @param g - The frame and the source/destination corners, size and radius.
 */
function healPatch(
  out: HalfImage,
  patch: Float32Array,
  g: PatchPlacement & { frame: RetouchFrame; sx0: number; sy0: number }
): void {
  const { frame, dx0, dy0, sx0, sy0, size, radius } = g
  const dest = readBlock(out, dx0, dy0, size)
  /**
   * Whether a block at this corner lies fully inside the image (Poisson needs real boundary pixels).
   * @param x - Left edge.
   * @param y - Top edge.
   * @returns True when it fits.
   */
  const inside = (x: number, y: number): boolean =>
    x + frame.x >= 0 && y + frame.y >= 0 && x + frame.x + size <= frame.width && y + frame.y + size <= frame.height
  if (size <= 320 && inside(dx0, dy0) && inside(sx0, sy0)) {
    let max = 1
    for (let i = 0; i < patch.length; i++) max = Math.max(max, patch[i], dest[i])
    poissonBlend(
      { data: patch, width: size, height: size },
      { data: dest, width: size, height: size },
      radius,
      Math.min(400, Math.max(60, size)),
      max
    )
  } else {
    const ms = meanOf(patch)
    const md = meanOf(dest)
    for (let i = 0; i < patch.length; i += 4)
      for (let ch = 0; ch < 3; ch++) patch[i + ch] = Math.max(patch[i + ch] + md[ch] - ms[ch], 0)
  }
}

/**
 * Feathered circular falloff: 1 inside `inner`, ramping linearly to 0 at `radius`.
 * @param dist - Distance from the patch centre.
 * @param inner - Radius of the fully opaque core.
 * @param radius - Outer radius.
 * @returns The edge weight in [0, 1].
 */
function featherEdge(dist: number, inner: number, radius: number): number {
  return dist <= inner ? 1 : Math.max(0, 1 - (dist - inner) / Math.max(radius - inner, 1e-6))
}

/**
 * Composites a patch with a feathered circular alpha (full inside radius·(1-feather), zero at the rim) times the
 * spot's opacity.
 * @param out - The image being retouched.
 * @param patch - The patch.
 * @param spot - The spot (feather, opacity).
 * @param g - Destination corner, size and radius.
 */
function compositePatch(out: HalfImage, patch: Float32Array, spot: RetouchSpot, g: PatchPlacement): void {
  const { dx0, dy0, size, radius } = g
  const { width, height } = out
  const inner = radius * (1 - Math.max(spot.feather / 100, 0.05))
  for (let y = 0; y < size; y++) {
    const ty = dy0 + y
    if (ty < 0 || ty >= height) continue
    for (let x = 0; x < size; x++) {
      const tx = dx0 + x
      if (tx < 0 || tx >= width) continue
      const a = featherEdge(Math.hypot(x + 0.5 - radius, y + 0.5 - radius), inner, radius) * (spot.opacity / 100)
      if (a <= 0) continue
      const t = (ty * width + tx) * 4
      const p = (y * size + x) * 4
      for (let ch = 0; ch < 3; ch++) {
        const base = fromHalf(out.data[t + ch])
        out.data[t + ch] = toHalf(base + (patch[p + ch] - base) * a)
      }
    }
  }
}

/**
 * Bakes retouch spots into a copy of a linear image (the input is left untouched).
 * Spot geometry is always relative to the full image; `frame` says where `img` sits in it, so the export can bake
 * spots into a region holding everything the spot reads (see `spotRegion`) with the exact full-image result.
 * @param img - The linear RAW or display image, or a region of it.
 * @param spots - Heal, clone and red-eye spots.
 * @param frame - The region's offset and the full image size (defaults to the whole image).
 * @returns The retouched copy, or the input when there are no spots.
 */
export function applyRetouchLinear<T extends HalfImage>(img: T, spots: RetouchSpot[], frame?: RetouchFrame): T {
  if (spots.length === 0) return img
  const f = frame ?? { x: 0, y: 0, width: img.width, height: img.height }
  const out: T = { ...img, data: new Uint16Array(img.data) }
  for (const spot of spots) {
    if (spot.mode === "redeye") {
      redEyeHalf(out, spot, f)
      continue
    }
    const radius = Math.max(spot.radius * f.width, 2)
    const size = Math.ceil(radius * 2)
    const dx0 = Math.round(spot.dstX * f.width - radius) - f.x
    const dy0 = Math.round(spot.dstY * f.height - radius) - f.y
    const sx0 = Math.round(spot.srcX * f.width - radius) - f.x
    const sy0 = Math.round(spot.srcY * f.height - radius) - f.y
    const patch = readBlock(out, sx0, sy0, size)
    if (spot.mode === "heal") healPatch(out, patch, { frame: f, dx0, dy0, sx0, sy0, size, radius })
    compositePatch(out, patch, spot, { dx0, dy0, size, radius })
  }
  return out
}
