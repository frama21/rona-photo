/** Parses XMP packets (Lightroom or RONA-written) into partial settings, rating, label and unmapped keys. */
import type { EditSettings } from "@/shared/entities/edit-settings"
import { COLOR_RANGES, createDefaultEditSettings, sanitizeCurvePoints } from "@/shared/entities/edit-settings"
import { capitalize } from "./crs-map.helpers"
import {
  GRAIN_KEYS,
  HSL_PREFIXES,
  KNOWN_CRS_KEYS,
  NOISE_KEYS,
  PARAMETRIC_KEYS,
  SHARPEN_KEYS,
  TONE_CURVE_KEYS,
  TOP_LEVEL_KEYS,
  VIGNETTE_KEYS
} from "@/shared/entities/xmp/constants"
import { collectNamespaceValues, toNumber, toBoolean, unescapeXml } from "./xml.helpers"

/**
 * HSL / Color Mixer values from crs keys.
 * @param values - crs key to raw value.
 * @param hsl - The defaults, filled in place.
 * @returns The filled group, or undefined when no key is present.
 */
function readHsl(values: Record<string, string>, hsl: EditSettings["hsl"]): EditSettings["hsl"] | undefined {
  let found = false
  for (const range of COLOR_RANGES) {
    const color = capitalize(range)
    for (const [prefix, field] of HSL_PREFIXES) {
      const value = toNumber(values[`${prefix}${color}`])
      if (value !== undefined) {
        hsl[range][field] = value
        found = true
      }
    }
  }
  return found ? hsl : undefined
}

/**
 * The tone curve from Lightroom's PV2012 point curves (rdf:Seq of "input, output" in 0..255) and parametric keys.
 * @param values - crs key to raw value.
 * @param curve - The defaults, filled in place.
 * @returns The filled curve, or undefined when no key is present.
 */
function readToneCurve(
  values: Record<string, string>,
  curve: EditSettings["toneCurve"]
): EditSettings["toneCurve"] | undefined {
  let found = false
  for (const [key, channel] of TONE_CURVE_KEYS) {
    const raw = values[key]
    if (raw === undefined) continue
    const points = [...raw.matchAll(/<rdf:li>\s*([-\d.]+)\s*,\s*([-\d.]+)\s*<\/rdf:li>/g)].map(m => [
      Number(m[1]) / 255,
      Number(m[2]) / 255
    ])
    curve[channel] = sanitizeCurvePoints(points)
    found = true
  }
  for (const [key, field] of PARAMETRIC_KEYS) {
    const value = toNumber(values[key])
    if (value !== undefined) {
      curve[field] = value
      found = true
    }
  }
  return found ? curve : undefined
}

/**
 * Split toning (and Lightroom's Color Grading Global wheel) mapped onto the color grading wheels.
 * @param values - crs key to raw value.
 * @param grading - The defaults, filled in place.
 * @returns The filled group, or undefined when no key is present.
 */
function readSplitToning(
  values: Record<string, string>,
  grading: EditSettings["colorGrading"]
): EditSettings["colorGrading"] | undefined {
  const splitToning: Array<[string, (value: number) => void]> = [
    ["SplitToningShadowHue", v => (grading.shadows.hue = v)],
    ["SplitToningShadowSaturation", v => (grading.shadows.sat = v)],
    ["SplitToningHighlightHue", v => (grading.highlights.hue = v)],
    ["SplitToningHighlightSaturation", v => (grading.highlights.sat = v)],
    ["SplitToningBalance", v => (grading.balance = v)],
    ["ColorGradeGlobalHue", v => (grading.global.hue = v)],
    ["ColorGradeGlobalSat", v => (grading.global.sat = v)],
    ["ColorGradeGlobalLum", v => (grading.global.lum = v)]
  ]
  let found = false
  for (const [key, apply] of splitToning) {
    const value = toNumber(values[key])
    if (value !== undefined) {
      apply(value)
      found = true
    }
  }
  return found ? grading : undefined
}

/**
 * The crop from crs keys.
 * @param values - crs key to raw value.
 * @param defaults - The default crop.
 * @returns The crop, or undefined when no crop key is present.
 */
function readCrop(
  values: Record<string, string>,
  defaults: EditSettings["crop"]
): EditSettings["crop"] | undefined {
  const hasCrop = toBoolean(values["HasCrop"])
  const cropLeft = toNumber(values["CropLeft"])
  const cropTop = toNumber(values["CropTop"])
  const cropRight = toNumber(values["CropRight"])
  const cropBottom = toNumber(values["CropBottom"])
  const cropAngle = toNumber(values["CropAngle"])
  const anyCrop =
    hasCrop !== undefined || [cropLeft, cropTop, cropRight, cropBottom, cropAngle].some(v => v !== undefined)
  if (!anyCrop) return undefined
  const x = cropLeft ?? 0
  const y = cropTop ?? 0
  return {
    ...defaults,
    enabled: hasCrop ?? true,
    angle: cropAngle ?? 0,
    aspectRatio: "free",
    rect: {
      x,
      y,
      width: (cropRight ?? 1) - x,
      height: (cropBottom ?? 1) - y
    }
  }
}

/**
 * Maps a bag of crs key → raw string values onto a Partial<EditSettings>.
 * Nested groups are emitted only when at least one of their keys is present,
 * with the remaining subkeys filled from defaults so partial application
 * stays safe.
 */
/**
 * Maps a bag of crs key → raw string values onto a Partial<EditSettings>.
 * Nested groups are emitted only when at least one of their keys is present,
 * with the remaining subkeys filled from defaults so partial application
 * stays safe.
 * @param values - crs key to raw value.
 * @returns The mapped settings.
 */
export function crsValuesToSettings(values: Record<string, string>): Partial<EditSettings> {
  const defaults = createDefaultEditSettings()
  const settings: Partial<EditSettings> = {}

  for (const [key, field] of TOP_LEVEL_KEYS) {
    const value = toNumber(values[key])
    if (value !== undefined) settings[field] = value
  }

  const mono = toBoolean(values["ConvertToGrayscale"])
  if (mono !== undefined) settings.monochrome = mono

  /**
   * Fills a settings group from its crs keys, only when at least one key is present.
   * @param base - The group's defaults.
   * @param keys - crs key and field pairs.
   * @returns The filled group, or undefined when none of its keys is present.
   */
  const mergeGroup = <T extends Record<string, number>>(
    base: T,
    keys: ReadonlyArray<[string, keyof T]>
  ): T | undefined => {
    let found = false
    for (const [key, field] of keys) {
      const value = toNumber(values[key])
      if (value !== undefined) {
        base[field] = value as T[keyof T]
        found = true
      }
    }
    return found ? base : undefined
  }

  const sharpening = mergeGroup(defaults.sharpening, SHARPEN_KEYS)
  if (sharpening) settings.sharpening = sharpening
  const noiseReduction = mergeGroup(defaults.noiseReduction, NOISE_KEYS)
  if (noiseReduction) settings.noiseReduction = noiseReduction
  const grain = mergeGroup(defaults.grain, GRAIN_KEYS)
  if (grain) settings.grain = grain
  const vignette = mergeGroup(defaults.vignette, VIGNETTE_KEYS)
  if (vignette) settings.vignette = vignette

  const toneCurve = readToneCurve(values, defaults.toneCurve)
  if (toneCurve) settings.toneCurve = toneCurve
  const hsl = readHsl(values, defaults.hsl)
  if (hsl) settings.hsl = hsl
  const colorGrading = readSplitToning(values, defaults.colorGrading)
  if (colorGrading) settings.colorGrading = colorGrading
  const crop = readCrop(values, defaults.crop)
  if (crop) settings.crop = crop

  return settings
}

/**
 * Parses an XMP packet (Lightroom sidecar or RONA-written) back into a
 * partial EditSettings plus rating/label. Tolerates missing keys and both
 * attribute form (crs:Key="v") and element form (<crs:Key>v</crs:Key>).
 * @param text - The XMP packet.
 * @returns The settings, rating, label and unmapped crs keys.
 */
export function parseXmpString(text: string): {
  settings: Partial<EditSettings>
  rating?: number
  label?: string
  /** crs keys RONA doesn't map, decoded, for lossless re-emit (`ImageRecord.xmpExtra`). */
  unmapped?: Record<string, string>
} {
  const crs = collectNamespaceValues(text, "crs")
  const xmp = collectNamespaceValues(text, "xmp")

  const settings = crsValuesToSettings(crs)

  const result: {
    settings: Partial<EditSettings>
    rating?: number
    label?: string
    unmapped?: Record<string, string>
  } = { settings }
  const rating = toNumber(xmp["Rating"])
  if (rating !== undefined) {
    result.rating = Math.min(5, Math.max(0, Math.round(rating)))
  }
  if (xmp["Label"] !== undefined && xmp["Label"] !== "") {
    result.label = xmp["Label"]
  }

  const unmapped: Record<string, string> = {}
  for (const [key, value] of Object.entries(crs)) {
    if (KNOWN_CRS_KEYS.has(key)) continue
    // Structured values (Seq/Bag, detected by a child tag) are kept verbatim and
    // re-emitted as elements; simple values are decoded and re-emitted as attrs.
    unmapped[key] = value.includes("<") ? value : unescapeXml(value)
  }
  if (Object.keys(unmapped).length > 0) result.unmapped = unmapped

  return result
}
