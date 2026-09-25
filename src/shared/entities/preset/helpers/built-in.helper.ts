import type { Preset } from "../types/preset.types"
import type { EditSettings } from "@/shared/entities/edit-settings"

/**
 * Builds a built-in preset.
 * @param id - The preset id.
 * @param name - The display name.
 * @param folder - The folder it is listed under.
 * @param panels - The panels it changes.
 * @param settings - The values it applies.
 * @returns The preset.
 */
function preset(
  id: string,
  name: string,
  folder: string,
  panels: Preset["panels"],
  settings: Partial<EditSettings>
): Preset {
  return {
    id: `builtin-${id}`,
    name,
    folder,
    category: "built-in",
    createdAt: "2026-01-01T00:00:00.000Z",
    panels,
    settings
  }
}

/** Lumen default preset pack (PRD FR-PRE-001 "Built-in"). */
export const BUILT_IN_PRESETS: Preset[] = [
  preset("warm-sunset", "Warm Sunset", "Lumen Color", ["light", "color", "colorGrading"], {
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
      blending: 55,
      balance: 15
    }
  }),
  preset("cool-fade", "Cool Fade", "Lumen Color", ["light", "color", "effects"], {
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
  preset("vivid-pop", "Vivid Pop", "Lumen Color", ["light", "color", "effects"], {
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
  preset("bw-punch", "B&W Punch", "Lumen Mono", ["light", "hsl", "effects"], {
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
  preset("matte-film", "Matte Film", "Lumen Film", ["light", "color", "colorGrading", "effects"], {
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
      blending: 50,
      balance: -10
    },
    clarity: -4,
    dehaze: 0,
    vignette: { amount: -10, midpoint: 50, feather: 75, roundness: 10 },
    grain: { amount: 30, size: 40, roughness: 50 }
  })
]
