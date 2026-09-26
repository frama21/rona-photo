import { type CameraProfileId, type EditSettings, COLOR_RANGES } from "@/shared/entities/edit-settings/index"
import { capitalize } from "@/shared/entities/xmp/helpers/crs-map.helper"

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

/**
 * `crs:ProcessVersion` a PV2 RAW writes: Lightroom's current process, whose *2012 slider keys LUMEN already maps.
 * LUMEN's own RAW process version (ADR-0022) lives on the record, not in this key.
 */
export const PV2_CRS_PROCESS_VERSION = "11.0"

/** `crs:CameraProfile` names LUMEN writes for its bundled profiles (ADR-0023). */
export const CRS_PROFILE_NAMES: Readonly<Record<CameraProfileId, string>> = {
  "lumen-color": "LUMEN Color",
  "lumen-neutral": "LUMEN Neutral",
  linear: "LUMEN Linear"
}

/** Lightroom profile names read as their closest LUMEN profile. */
export const CRS_PROFILE_ALIASES: Readonly<Record<string, CameraProfileId>> = {
  "Adobe Color": "lumen-color",
  "Adobe Standard": "lumen-color",
  "Adobe Neutral": "lumen-neutral"
}
