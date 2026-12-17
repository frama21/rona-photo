import { whiteBalanceGains } from "@/core/color/helpers"
import type { RawColor } from "@/core/color/types"
import { COLOR_RANGES, toneCurveTable, type EditSettings } from "@/core/entities/edit-settings"
import { ADJUST_CURVE_SLOT } from "@/core/render/constants"
import { wheelTint } from "./gpu-codes.helpers"
import { clearDisplayTone, newAdjustUniformBlock } from "./pv2-input.helpers"

/**
 * Uniforms for the global adjustment pass.
 * @param linearColor - The linear source's camera colour, or null.
 * @param settings - The develop settings.
 * @param lutLoaded - Whether a LUT texture is loaded.
 * @returns The uniform block.
 */
export function adjustUniforms(
  linearColor: RawColor | null,
  settings: EditSettings,
  lutLoaded: boolean
): Float32Array {
  const { d, exposureOffset } = newAdjustUniformBlock(linearColor, settings)
  const gains = whiteBalanceGains(settings.temp, settings.tint)
  d.set([gains[0], gains[1], gains[2], settings.exposure + exposureOffset], 0)
  d.set([settings.contrast / 100, settings.highlights / 100, settings.shadows / 100, settings.whites / 100], 4)
  d.set([settings.blacks / 100, settings.vibrance / 100, settings.saturation / 100, settings.dehaze / 100], 8)
  if (linearColor) clearDisplayTone(d) // PV2 applies these in the linear prologue (d[28..29])
  const curve = toneCurveTable(settings.toneCurve)
  if (curve) {
    d[ADJUST_CURVE_SLOT * 4] = 1
    d.set(curve, (ADJUST_CURVE_SLOT + 1) * 4)
  }
  const cg = settings.colorGrading
  const lutOn = lutLoaded && settings.lut.enabled
  d.set([settings.monochrome ? 1 : 0, lutOn ? 1 : 0, settings.lut.intensity / 100, cg.blending / 100], 12)
  d.set([cg.balance / 100], 16)
  COLOR_RANGES.forEach((range, i) => {
    const a = settings.hsl[range]
    d.set([a.hue / 100, a.sat / 100, a.lum / 100, 0], (5 + i) * 4)
  })
  // Global rides in the four .w lanes: its tint (r, g, b) and its luminance.
  const global = wheelTint(cg.global)
  d.set([...wheelTint(cg.shadows), global[0]], 13 * 4)
  d.set([...wheelTint(cg.midtones), global[1]], 14 * 4)
  d.set([...wheelTint(cg.highlights), global[2]], 15 * 4)
  d.set([cg.shadows.lum / 100, cg.midtones.lum / 100, cg.highlights.lum / 100, cg.global.lum / 100], 16 * 4)
  return d
}
