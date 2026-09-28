import type { EditSettings } from "@/shared/entities/edit-settings"
import type { TileUniforms } from "@/core/render/types/tile.types"
import { clamp } from "@/core/helpers"

/**
 * Uniforms for the finish pass.
 * @param settings - The develop settings.
 * @param target - The target (for its size).
 * @param grainSeed - Seed for the grain pattern.
 * @param tu - The render's full-frame placement.
 * @returns The uniform block.
 */
export function finishUniforms(
  settings: EditSettings,
  target: { width: number; height: number },
  grainSeed: number,
  tu: TileUniforms
): Float32Array {
  const d = new Float32Array(7 * 4)
  d.set(tu.tile, 24)
  d.set([1 / target.width, 1 / target.height, settings.clarity / 100, settings.sharpening.amount / 100], 0)
  d.set(
    [
      settings.sharpening.radius,
      settings.sharpening.detail / 100,
      settings.sharpening.masking / 100,
      settings.noiseReduction.luminance / 100
    ],
    4
  )
  d.set(
    [
      settings.noiseReduction.luminanceDetail / 100,
      settings.noiseReduction.luminanceContrast / 100,
      settings.noiseReduction.color / 100,
      settings.noiseReduction.colorDetail / 100
    ],
    8
  )
  d.set(
    [
      settings.vignette.amount / 100,
      settings.vignette.midpoint / 100,
      settings.vignette.feather / 100,
      clamp(settings.vignette.roundness / 100, -1, 1)
    ],
    12
  )
  d.set([settings.grain.amount / 100, settings.grain.size / 100, settings.grain.roughness / 100, grainSeed], 16)
  d.set([tu.outputWidth / Math.max(tu.outputHeight, 1), 0, 0, 0], 20)
  return d
}
