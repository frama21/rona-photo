import type {
  ColorRange,
  CurvePoint,
  EditSettings,
  MaskAdjustments,
  ToneCurve
} from "../types/edit-settings.types"
import {
  COLOR_RANGES,
  DEFAULT_CAMERA_PROFILE
} from "@/shared/entities/edit-settings/constants/edit-settings.constants"

/**
 * HSL adjustments at zero for every colour range.
 * @returns The neutral HSL table.
 */
function zeroHSL(): Record<ColorRange, { hue: number; sat: number; lum: number }> {
  return Object.fromEntries(COLOR_RANGES.map(c => [c, { hue: 0, sat: 0, lum: 0 }])) as EditSettings["hsl"]
}

/**
 * A tone curve that changes nothing: straight point curves, parametric regions at zero.
 * @returns A fresh default tone curve.
 */
export function createDefaultToneCurve(): ToneCurve {
  /**
   * A straight point curve.
   * @returns Its two end points.
   */
  const line = (): CurvePoint[] => [
    [0, 0],
    [1, 1]
  ]
  return {
    rgb: line(),
    red: line(),
    green: line(),
    blue: line(),
    shadows: 0,
    darks: 0,
    lights: 0,
    highlights: 0,
    shadowSplit: 25,
    midtoneSplit: 50,
    highlightSplit: 75
  }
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
    toneCurve: createDefaultToneCurve(),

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

    cameraProfile: { id: DEFAULT_CAMERA_PROFILE, amount: 100 },

    // `hash` exists as a key so hydration keeps it; undefined is omitted from JSON, so every signature without a LUT is unchanged.
    lut: { enabled: false, fileName: null, intensity: 100, hash: undefined }
  }
}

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
