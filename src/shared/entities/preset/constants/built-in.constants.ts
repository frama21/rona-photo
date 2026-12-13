import type { Preset } from "@/shared/entities/preset/types"
import { preset } from "@/shared/entities/preset/helpers"

/**
 * Rona default preset pack (PRD FR-PRE-001 "Built-in"). Presets overlay only the values they list, so every color
 * look sets `monochrome: false` (Lightroom's Treatment: Color); otherwise a look picked after B&W Punch stays gray.
 */
export const BUILT_IN_PRESETS: Preset[] = [
  preset("warm-sunset", "Warm Sunset", "Rona Color", ["light", "color", "colorGrading"], {
    monochrome: false,
    exposure: 0.1,
    contrast: 12,
    highlights: -25,
    shadows: 18,
    temp: 6800,
    tint: 6,
    vibrance: 22,
    saturation: 4,
    colorGrading: {
      shadows: { hue: 220, sat: 12, lum: -4 },
      midtones: { hue: 35, sat: 8, lum: 0 },
      highlights: { hue: 45, sat: 18, lum: 4 },
      global: { hue: 0, sat: 0, lum: 0 },
      blending: 55,
      balance: 15
    }
  }),
  preset("cool-fade", "Cool Fade", "Rona Color", ["light", "color", "effects"], {
    monochrome: false,
    contrast: -14,
    blacks: 22,
    whites: -10,
    temp: 4900,
    vibrance: -8,
    saturation: -12,
    clarity: -6,
    dehaze: -4,
    vignette: { amount: -12, midpoint: 50, feather: 70, roundness: 0 },
    grain: { amount: 18, size: 30, roughness: 55 }
  }),
  preset("vivid-pop", "Vivid Pop", "Rona Color", ["light", "color", "effects"], {
    monochrome: false,
    exposure: 0.05,
    contrast: 24,
    highlights: -18,
    shadows: 12,
    whites: 8,
    blacks: -8,
    vibrance: 35,
    saturation: 8,
    clarity: 14,
    dehaze: 6,
    vignette: { amount: -8, midpoint: 55, feather: 60, roundness: 0 },
    grain: { amount: 0, size: 25, roughness: 50 }
  }),
  preset("bw-punch", "B&W Punch", "Rona Mono", ["light", "hsl", "effects"], {
    contrast: 30,
    highlights: -15,
    shadows: 10,
    whites: 12,
    blacks: -15,
    monochrome: true,
    clarity: 22,
    dehaze: 0,
    vignette: { amount: -18, midpoint: 45, feather: 65, roundness: 0 },
    grain: { amount: 25, size: 35, roughness: 60 }
  }),
  preset("matte-film", "Matte Film", "Rona Film", ["light", "color", "colorGrading", "effects"], {
    monochrome: false,
    contrast: -8,
    blacks: 28,
    shadows: 14,
    highlights: -12,
    temp: 5800,
    vibrance: -5,
    colorGrading: {
      shadows: { hue: 160, sat: 8, lum: 2 },
      midtones: { hue: 0, sat: 0, lum: 0 },
      highlights: { hue: 55, sat: 6, lum: 0 },
      global: { hue: 0, sat: 0, lum: 0 },
      blending: 50,
      balance: -10
    },
    clarity: -4,
    dehaze: 0,
    vignette: { amount: -10, midpoint: 50, feather: 75, roundness: 10 },
    grain: { amount: 30, size: 40, roughness: 50 }
  })
]
