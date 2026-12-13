import type { ParamMeta } from "@/shared/entities/edit-settings/types/defaults.types"
import type { PanelKey, EditSettings } from "@/shared/entities/edit-settings/types/edit-settings.types"

export const LIGHT_PARAMS: Record<string, ParamMeta> = {
  exposure: { label: "Exposure", min: -5, max: 5, step: 0.01, decimals: 2, defaultValue: 0, unit: "EV" },
  contrast: { label: "Contrast", min: -100, max: 100, step: 1, decimals: 0, defaultValue: 0 },
  highlights: { label: "Highlights", min: -100, max: 100, step: 1, decimals: 0, defaultValue: 0 },
  shadows: { label: "Shadows", min: -100, max: 100, step: 1, decimals: 0, defaultValue: 0 },
  whites: { label: "Whites", min: -100, max: 100, step: 1, decimals: 0, defaultValue: 0 },
  blacks: { label: "Blacks", min: -100, max: 100, step: 1, decimals: 0, defaultValue: 0 }
}

export const COLOR_PARAMS: Record<string, ParamMeta> = {
  temp: { label: "Temp", min: 2000, max: 50000, step: 50, decimals: 0, defaultValue: 5500, unit: "K" },
  tint: { label: "Tint", min: -150, max: 150, step: 1, decimals: 0, defaultValue: 0 },
  vibrance: { label: "Vibrance", min: -100, max: 100, step: 1, decimals: 0, defaultValue: 0 },
  saturation: { label: "Saturation", min: -100, max: 100, step: 1, decimals: 0, defaultValue: 0 }
}

export const EFFECTS_PARAMS: Record<string, ParamMeta> = {
  clarity: { label: "Clarity", min: -100, max: 100, step: 1, decimals: 0, defaultValue: 0 },
  dehaze: { label: "Dehaze", min: -100, max: 100, step: 1, decimals: 0, defaultValue: 0 }
}

/** Fields belonging to each panel — used by resetPanel and partial presets. */
export const PANEL_FIELDS: Record<PanelKey, (keyof EditSettings)[]> = {
  light: ["cameraProfile", "exposure", "contrast", "highlights", "shadows", "whites", "blacks", "toneCurve"],
  color: ["temp", "tint", "vibrance", "saturation"],
  colorGrading: ["colorGrading"],
  hsl: ["hsl", "monochrome"],
  effects: ["clarity", "dehaze", "vignette", "grain"],
  detail: ["sharpening", "noiseReduction"],
  optics: ["lensProfile", "defringe"],
  geometry: ["geometry"],
  crop: ["crop"],
  retouch: ["retouch"],
  lut: ["lut"]
}

export const PANEL_LABELS: Record<PanelKey, string> = {
  light: "Light",
  color: "Color",
  colorGrading: "Color Grading",
  hsl: "HSL / Color Mixer",
  effects: "Effects",
  detail: "Detail",
  optics: "Optics",
  geometry: "Geometry",
  crop: "Crop",
  retouch: "Healing",
  lut: "LUT"
}
