import { degToRad } from "@/core/helpers"
import type { Mask } from "@/core/entities/masks"
import type { TileUniforms } from "@/core/render/types"

/**
 * Uniforms for the coverage pass: shape + refine + combineMode (d[0].w).
 * @param mask - The mask.
 * @param combineMode - Shader code of the combine mode.
 * @param tu - The current tile's uniforms.
 * @param detailScale - Output pixels per preview pixel.
 * @returns The uniform block.
 */
export function coverageUniforms(
  mask: Mask,
  combineMode: number,
  tu: TileUniforms,
  detailScale: number
): Float32Array {
  const d = new Float32Array(8 * 4)
  // Shapes, refine radius and aspect are in full-frame units, even when the target is one tile.
  d.set(tu.tile, 28)
  let kind = 0
  if (mask.kind === "linear") kind = 1
  else if (mask.kind === "radial") kind = 2
  d.set([kind, mask.invert ? 1 : 0, mask.density / 100, combineMode], 0)
  if (mask.kind === "linear") d.set([mask.x0, mask.y0, mask.x1, mask.y1], 4)
  else d.set([0, 0, 0, 1], 4)
  if (mask.kind === "radial") {
    d.set([mask.cx, mask.cy, mask.rx, mask.ry], 8)
    d.set([degToRad(mask.angle), mask.feather / 100], 12)
  } else {
    d.set([0.5, 0.5, 0.3, 0.3], 8)
    d.set([0, 0.5], 12)
  }
  d.set(
    [
      (mask.refineExpand ?? 0) / 100,
      (mask.refineSmooth ?? 0) / 100,
      detailScale / tu.outputWidth,
      detailScale / tu.outputHeight
    ],
    24
  )
  return d
}

/**
 * Uniforms for applying a group's base adjustments through prebaked coverage.
 * @param base - The group's base mask.
 * @param overlayOnly - Draw only the red mask overlay.
 * @returns The uniform block.
 */
export function maskApplyUniforms(base: Mask, overlayOnly: boolean): Float32Array {
  const d = new Float32Array(8 * 4)
  d.set([3, 0, 1, overlayOnly ? 1 : 0], 0) // kind=3 (prebaked), invert=0, density=1
  const a = base.adjustments
  d.set([a.exposure, a.contrast / 100], 14)
  d.set([a.highlights / 100, a.shadows / 100, a.whites / 100, a.blacks / 100], 16)
  d.set([a.temp / 100, a.tint / 100, a.saturation / 100, a.clarity / 100], 20)
  return d
}
