/** Adobe Camera Raw (`crs:`) key tables: the single mapping used by both the writer and the reader (SDD §4.1 xmp-map). */
import type { EditSettings } from "@/shared/entities/edit-settings"
import { COLOR_RANGES } from "@/shared/entities/edit-settings"

export const CRS_NS = "http://ns.adobe.com/camera-raw-settings/1.0/"
export const XMP_NS = "http://ns.adobe.com/xap/1.0/"

/** Top-level numeric EditSettings fields ↔ crs keys. */
export const TOP_LEVEL_KEYS: ReadonlyArray<
  [
    crsKey: string,
    field:
      | "exposure"
      | "contrast"
      | "highlights"
      | "shadows"
      | "whites"
      | "blacks"
      | "temp"
      | "tint"
      | "vibrance"
      | "saturation"
      | "clarity"
      | "dehaze"
  ]
> = [
  ["Exposure2012", "exposure"],
  ["Contrast2012", "contrast"],
  ["Highlights2012", "highlights"],
  ["Shadows2012", "shadows"],
  ["Whites2012", "whites"],
  ["Blacks2012", "blacks"],
  ["Temperature", "temp"],
  ["Tint", "tint"],
  ["Vibrance", "vibrance"],
  ["Saturation", "saturation"],
  ["Clarity2012", "clarity"],
  ["Dehaze", "dehaze"]
]

export const SHARPEN_KEYS: ReadonlyArray<[string, keyof EditSettings["sharpening"]]> = [
  ["Sharpness", "amount"],
  ["SharpenRadius", "radius"],
  ["SharpenDetail", "detail"],
  ["SharpenEdgeMasking", "masking"]
]

export const NOISE_KEYS: ReadonlyArray<[string, keyof EditSettings["noiseReduction"]]> = [
  ["LuminanceSmoothing", "luminance"],
  ["ColorNoiseReduction", "color"]
]

export const GRAIN_KEYS: ReadonlyArray<[string, keyof EditSettings["grain"]]> = [
  ["GrainAmount", "amount"],
  ["GrainSize", "size"],
  ["GrainFrequency", "roughness"]
]

export const VIGNETTE_KEYS: ReadonlyArray<[string, keyof EditSettings["vignette"]]> = [
  ["PostCropVignetteAmount", "amount"],
  ["PostCropVignetteMidpoint", "midpoint"],
  ["PostCropVignetteFeather", "feather"],
  ["PostCropVignetteRoundness", "roundness"]
]

export const HSL_PREFIXES: ReadonlyArray<[prefix: string, field: "hue" | "sat" | "lum"]> = [
  ["HueAdjustment", "hue"],
  ["SaturationAdjustment", "sat"],
  ["LuminanceAdjustment", "lum"]
]

/**
 * Upper-cases the first letter.
 * @param word - The word.
 * @returns The capitalised word.
 */
export function capitalize(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1)
}

/**
 * Every crs key LUMEN maps itself. Anything outside this set that a Lightroom
 * sidecar carries (ProcessVersion, ToneCurve*, PointColor…) is stashed verbatim
 * on the image and re-emitted on write, so a LUMEN round-trip is non-lossy.
 */
export const KNOWN_CRS_KEYS: ReadonlySet<string> = new Set<string>([
  ...TOP_LEVEL_KEYS.map(([key]) => key),
  ...SHARPEN_KEYS.map(([key]) => key),
  ...NOISE_KEYS.map(([key]) => key),
  ...GRAIN_KEYS.map(([key]) => key),
  ...VIGNETTE_KEYS.map(([key]) => key),
  "ConvertToGrayscale",
  ...COLOR_RANGES.flatMap(range => HSL_PREFIXES.map(([prefix]) => `${prefix}${capitalize(range)}`)),
  "SplitToningShadowHue",
  "SplitToningShadowSaturation",
  "SplitToningHighlightHue",
  "SplitToningHighlightSaturation",
  "SplitToningBalance",
  "HasCrop",
  "CropLeft",
  "CropTop",
  "CropRight",
  "CropBottom",
  "CropAngle"
])
