import type { Range } from "@/core/entities/edit-settings/types"

export const PCT: Range = [0, 100]

export const SIGNED: Range = [-100, 100]

/** Ranges by dotted path (from the documented ranges in `types.ts` and the panels' slider metadata). */
export const RANGES: Record<string, Range> = {
  "cameraProfile.amount": [0, 200],
  exposure: [-5, 5],
  contrast: SIGNED,
  highlights: SIGNED,
  shadows: SIGNED,
  whites: SIGNED,
  blacks: SIGNED,
  temp: [2000, 50000],
  tint: [-150, 150],
  vibrance: SIGNED,
  saturation: SIGNED,
  clarity: SIGNED,
  dehaze: SIGNED,
  "colorGrading.blending": PCT,
  "colorGrading.balance": SIGNED,
  "vignette.amount": SIGNED,
  "vignette.midpoint": PCT,
  "vignette.feather": PCT,
  "vignette.roundness": SIGNED,
  "grain.amount": PCT,
  "grain.size": PCT,
  "grain.roughness": PCT,
  "sharpening.amount": [0, 150],
  "sharpening.radius": [0.5, 3],
  "sharpening.detail": PCT,
  "sharpening.masking": PCT,
  "noiseReduction.luminance": PCT,
  "noiseReduction.luminanceDetail": PCT,
  "noiseReduction.luminanceContrast": PCT,
  "noiseReduction.color": PCT,
  "noiseReduction.colorDetail": PCT,
  "lensProfile.distortion": SIGNED,
  "lensProfile.caRed": SIGNED,
  "lensProfile.caBlue": SIGNED,
  "lensProfile.vignetteAmount": SIGNED,
  "lensProfile.vignetteMidpoint": PCT,
  "defringe.amount": PCT,
  "geometry.vertical": SIGNED,
  "geometry.horizontal": SIGNED,
  "geometry.rotate": [-45, 45],
  "geometry.aspect": SIGNED,
  "geometry.scale": [50, 150],
  "geometry.xOffset": SIGNED,
  "geometry.yOffset": SIGNED,
  "crop.angle": [-45, 45],
  "lut.intensity": PCT
}

/** RANGES with each path split once: opening a project clamps every photo and history step, millions of lookups. */
export const RANGE_PATHS = Object.entries(RANGES).map(([path, range]) => [path.split("."), range] as const)
