import {
  type CameraProfileId,
  type CurveChannel,
  type EditSettings,
  type ToneCurve,
  COLOR_RANGES
} from "@/shared/entities/edit-settings"
import { capitalize } from "@/shared/entities/xmp/helpers/crs-map.helpers"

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

/** The XMP PV2012 point curves (rdf:Seq of "input, output" in 0..255) and the RONA channel each maps to. */
export const TONE_CURVE_KEYS: ReadonlyArray<[key: string, channel: CurveChannel]> = [
  ["ToneCurvePV2012", "rgb"],
  ["ToneCurvePV2012Red", "red"],
  ["ToneCurvePV2012Green", "green"],
  ["ToneCurvePV2012Blue", "blue"]
]

/** The XMP parametric curve keys and their RONA fields (same ranges: -100..100, splits 0..100). */
export const PARAMETRIC_KEYS: ReadonlyArray<[key: string, field: Exclude<keyof ToneCurve, CurveChannel>]> = [
  ["ParametricShadows", "shadows"],
  ["ParametricDarks", "darks"],
  ["ParametricLights", "lights"],
  ["ParametricHighlights", "highlights"],
  ["ParametricShadowSplit", "shadowSplit"],
  ["ParametricMidtoneSplit", "midtoneSplit"],
  ["ParametricHighlightSplit", "highlightSplit"]
]

/**
 * Every crs key RONA maps itself. Anything outside this set that another editor's
 * sidecar carries (ProcessVersion, ToneCurve*, PointColor…) is stashed verbatim
 * on the image and re-emitted on write, so a RONA round-trip is non-lossy.
 */
export const KNOWN_CRS_KEYS: ReadonlySet<string> = new Set<string>([
  ...TOP_LEVEL_KEYS.map(([key]) => key),
  ...SHARPEN_KEYS.map(([key]) => key),
  ...NOISE_KEYS.map(([key]) => key),
  ...GRAIN_KEYS.map(([key]) => key),
  ...VIGNETTE_KEYS.map(([key]) => key),
  "ConvertToGrayscale",
  ...TONE_CURVE_KEYS.map(([key]) => key),
  ...PARAMETRIC_KEYS.map(([key]) => key),
  ...COLOR_RANGES.flatMap(range => HSL_PREFIXES.map(([prefix]) => `${prefix}${capitalize(range)}`)),
  "SplitToningShadowHue",
  "SplitToningShadowSaturation",
  "SplitToningHighlightHue",
  "SplitToningHighlightSaturation",
  "SplitToningBalance",
  "ColorGradeGlobalHue",
  "ColorGradeGlobalSat",
  "ColorGradeGlobalLum",
  "HasCrop",
  "CropLeft",
  "CropTop",
  "CropRight",
  "CropBottom",
  "CropAngle"
])

/**
 * `crs:ProcessVersion` a PV2 RAW writes: the current camera-raw process, whose *2012 slider keys RONA already maps.
 * RONA's own RAW process version (ADR-0022) lives on the record, not in this key.
 */
export const PV2_CRS_PROCESS_VERSION = "11.0"

/** `crs:CameraProfile` names RONA writes for its bundled profiles (ADR-0023). */
export const CRS_PROFILE_NAMES: Readonly<Record<CameraProfileId, string>> = {
  "rona-color": "RONA Color",
  "rona-neutral": "RONA Neutral",
  linear: "RONA Linear"
}

/** Camera-raw profile names read as their closest RONA profile. */
export const CRS_PROFILE_ALIASES: Readonly<Record<string, CameraProfileId>> = {
  "Adobe Color": "rona-color",
  "Adobe Standard": "rona-color",
  "Adobe Neutral": "rona-neutral"
}
