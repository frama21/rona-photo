import { DETAIL_REF_PX, DETAIL_SNAP } from "@/core/render/constants/detail-scale.constants"
import type { EditSettings } from "@/shared/entities/edit-settings"
import type { SharpenTerms } from "@/core/render/types/detail-scale.types"

/**
 * The scale of the detail parameters for one render (ADR-0049): how many output pixels the whole uncropped frame has,
 * relative to the reference size Develop is edited at. Develop at 1920 px gives 1, a 6000 px export 3.125.
 * @param output - The render's output size (after crop).
 * @param source - The size of the uncropped source being rendered (before quarter turns).
 * @param settings - The develop settings (crop, quarter turns).
 * @param applyCrop - Whether the crop window is applied.
 * @param fullLongEdge - Long edge of the uncropped original; defaults to the source's.
 * @returns The detail scale (exactly 1 within crop rounding of Develop's own).
 */
export function detailScaleFor(
  output: { width: number; height: number },
  source: { width: number; height: number },
  settings: EditSettings,
  applyCrop: boolean,
  fullLongEdge?: number
): number {
  const turned = settings.geometry.rotate90 === 90 || settings.geometry.rotate90 === 270
  const effW = turned ? source.height : source.width
  const effH = turned ? source.width : source.height
  const rect = applyCrop && settings.crop.enabled ? settings.crop.rect : { width: 1, height: 1 }
  // Whole-frame long edge in this render's pixels: the cropped long side divided by the fraction the crop keeps.
  const perFrame = effW >= effH ? output.width / rect.width : output.height / rect.height
  const ref = Math.min(fullLongEdge ?? Math.max(effW, effH), DETAIL_REF_PX)
  const s = perFrame / Math.max(ref, 1)
  return Math.abs(s - 1) < DETAIL_SNAP ? 1 : s
}

/**
 * A halo reach grown for the detail scale (a larger scale reads farther); never below the unscaled reach.
 * @param reachPx - The reach at scale 1, in output pixels.
 * @param scale - The detail scale.
 * @returns The reach in output pixels.
 */
export function scaledReach(reachPx: number, scale: number): number {
  return Math.ceil(reachPx * Math.max(1, scale))
}

/**
 * The sharpening terms for one render. The user's radius scales with the frame; output sharpening keeps its radius in
 * output pixels. At scale 1 both have the same radius, so they merge into one term: today's result, bit for bit.
 * @param sharpening - The user's sharpening settings.
 * @param scale - The detail scale.
 * @param outputAmount - Output-sharpening amount in percent (0 for none).
 * @returns The term(s), amounts as fractions.
 */
export function sharpenTerms(
  sharpening: EditSettings["sharpening"],
  scale: number,
  outputAmount: number
): SharpenTerms {
  if (outputAmount <= 0 || scale === 1) {
    return {
      amount: Math.min(150, sharpening.amount + Math.max(0, outputAmount)) / 100,
      radius: sharpening.radius * scale,
      outAmount: 0,
      outRadius: sharpening.radius
    }
  }
  return {
    amount: sharpening.amount / 100,
    radius: sharpening.radius * scale,
    outAmount: outputAmount / 100,
    outRadius: sharpening.radius
  }
}
