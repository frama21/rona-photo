import type { ColorRange, EditSettings, MaskAdjustments, PanelKey } from "./types"
import { COLOR_RANGES } from "./types"

/**
 * HSL adjustments at zero for every colour range.
 * @returns The neutral HSL table.
 */
function zeroHSL(): Record<ColorRange, { hue: number; sat: number; lum: number }> {
  return Object.fromEntries(COLOR_RANGES.map(c => [c, { hue: 0, sat: 0, lum: 0 }])) as EditSettings["hsl"]
}

/**
 * Develop settings for an unedited photo.
 * @returns A fresh default settings object.
 */
export function createDefaultEditSettings(): EditSettings {
  return {
    exposure: 0,
    contrast: 0,
    highlights: 0,
    shadows: 0,
    whites: 0,
    blacks: 0,

    temp: 5500,
    tint: 0,
    vibrance: 0,
    saturation: 0,

    colorGrading: {
      shadows: { hue: 0, sat: 0, lum: 0 },
      midtones: { hue: 0, sat: 0, lum: 0 },
      highlights: { hue: 0, sat: 0, lum: 0 },
      blending: 50,
      balance: 0
    },

    hsl: zeroHSL(),
    monochrome: false,

    clarity: 0,
    dehaze: 0,
    vignette: { amount: 0, midpoint: 50, feather: 50, roundness: 0 },
    grain: { amount: 0, size: 25, roughness: 50 },

    sharpening: { amount: 0, radius: 1.0, detail: 25, masking: 0 },
    noiseReduction: {
      luminance: 0,
      luminanceDetail: 50,
      luminanceContrast: 0,
      color: 0,
      colorDetail: 50
    },

    lensProfile: {
      enabled: false,
      make: "",
      model: "",
      distortion: 0,
      caRed: 0,
      caBlue: 0,
      vignetteAmount: 0,
      vignetteMidpoint: 50
    },
    defringe: { enabled: false, amount: 0, purpleHue: [30, 70], greenHue: [40, 60] },

    geometry: {
      upright: "off",
      vertical: 0,
      horizontal: 0,
      rotate: 0,
      aspect: 0,
      scale: 100,
      xOffset: 0,
      yOffset: 0,
      flipH: false,
      flipV: false,
      rotate90: 0
    },
    crop: {
      enabled: false,
      aspectRatio: "original",
      customRatio: [1, 1],
      angle: 0,
      constrainToImage: true,
      rect: { x: 0, y: 0, width: 1, height: 1 }
    },

    retouch: [],

    aiEnhance: false,
    aiNoiseReduction: { enabled: false, strength: 50 },
    aiSuperResolution: { enabled: false, scale: 1 },

    lut: { enabled: false, fileName: null, intensity: 100 }
  }
}

export const DEFAULT_EDIT_SETTINGS: Readonly<EditSettings> = Object.freeze(createDefaultEditSettings())

/**
 * Local adjustments for a new mask (all neutral).
 * @returns A fresh default adjustments object.
 */
export function createDefaultMaskAdjustments(): MaskAdjustments {
  return {
    exposure: 0,
    contrast: 0,
    highlights: 0,
    shadows: 0,
    whites: 0,
    blacks: 0,
    temp: 0,
    tint: 0,
    saturation: 0,
    clarity: 0
  }
}

/** Slider metadata for building panels, history labels, and reset logic. */
export interface ParamMeta {
  label: string
  min: number
  max: number
  step: number
  decimals: number
  defaultValue: number
  /** Shown after the value for assistive tech, e.g. "EV" (SRS-CTL-007). */
  unit?: string
}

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
  light: ["exposure", "contrast", "highlights", "shadows", "whites", "blacks"],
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
