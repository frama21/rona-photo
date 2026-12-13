import { displayKelvin, storedTempForKelvin } from "@/core/color/helpers/raw-color.helpers"
import type { SliderDisplay } from "@/features/develop/components/edit-panel/types/adjustment-slider.types"

/**
 * Temp/Tint rows for a PV2 RAW (ADR-0022): the stored values are shifts from As Shot (5500 K / 0), shown as the
 * real Kelvin and tint around the file's as-shot white.
 * @param asShot - The file's as-shot temperature and tint.
 * @returns The two display mappings.
 */
export function asShotWbDisplays(asShot: { kelvin: number; tint: number }): {
  temp: SliderDisplay
  tint: SliderDisplay
} {
  return {
    temp: {
      toDisplay: v => displayKelvin(v, asShot.kelvin),
      fromDisplay: k => storedTempForKelvin(k, asShot.kelvin),
      min: displayKelvin(2000, asShot.kelvin),
      max: displayKelvin(50000, asShot.kelvin)
    },
    tint: {
      toDisplay: v => v + asShot.tint,
      fromDisplay: d => Math.min(Math.max(d - asShot.tint, -150), 150),
      min: -150 + asShot.tint,
      max: 150 + asShot.tint
    }
  }
}
