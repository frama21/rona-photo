/** Serialises develop settings as a camera-raw (`crs:`) XMP sidecar. */
import { isPresetLabel, isPv2Raw, type ImageRecord } from "@/core/entities/image-record"
import { pv2WhiteBalanceToCrs } from "./white-balance.helpers"
import { capitalize } from "@/core/helpers"
import {
  CRS_NS,
  CRS_PROFILE_NAMES,
  GRAIN_KEYS,
  HSL_PREFIXES,
  KNOWN_CRS_KEYS,
  NOISE_KEYS,
  PARAMETRIC_KEYS,
  PV2_CRS_PROCESS_VERSION,
  SHARPEN_KEYS,
  TONE_CURVE_KEYS,
  TOP_LEVEL_KEYS,
  VIGNETTE_KEYS,
  XMP_NS
} from "@/core/entities/xmp/constants"
import { num, bool, escapeXml, isStructuredCrsValue } from "./xml.helpers"
import { COLOR_RANGES } from "@/core/entities/edit-settings"

/**
 * Re-emits the crs keys RONA doesn't model: structured values as child elements, the rest as attributes.
 * @param extra - The captured crs keys.
 * @param hasWb - Whether RONA already wrote the PV2 white-balance keys (they win).
 * @param add - Adds one escaped attribute.
 * @returns The child element lines.
 */
function emitExtras(
  extra: Record<string, string>,
  hasWb: boolean,
  add: (ns: "crs", key: string, value: string) => void
): string[] {
  const children: string[] = []
  for (const [key, value] of Object.entries(extra)) {
    if (
      KNOWN_CRS_KEYS.has(key) ||
      (hasWb && (key === "WhiteBalance" || key === "ProcessVersion" || key === "CameraProfile"))
    )
      continue
    // Re-emit verbatim ONLY a value that validates as a safe rdf structured value;
    // anything else (incl. a breakout payload) goes through add(), which escapes it.
    if (value.includes("<") && isStructuredCrsValue(value)) {
      children.push(`   <crs:${key}>${value}</crs:${key}>`)
    } else {
      add("crs", key, value)
    }
  }
  return children
}

/**
 * The tone curve in the camera-raw XMP form: parametric keys as attributes, each point curve as an rdf:Seq of
 * "input, output" in 0..255.
 * @param curve - The tone curve.
 * @param add - Attribute sink.
 * @returns The child element lines.
 */
function emitToneCurve(
  curve: ImageRecord["editSettings"]["toneCurve"],
  add: (ns: "crs", key: string, value: string) => void
): string[] {
  for (const [key, field] of PARAMETRIC_KEYS) add("crs", key, num(curve[field]))
  return TONE_CURVE_KEYS.map(([key, channel]) => {
    const items = curve[channel].map(([x, y]) => `<rdf:li>${Math.round(x * 255)}, ${Math.round(y * 255)}</rdf:li>`)
    return `   <crs:${key}><rdf:Seq>${items.join("")}</rdf:Seq></crs:${key}>`
  })
}

/**
 * Adds the top-level Basic-panel keys, with the PV2 white balance, WB mode, process version and profile when present.
 * @param s - The develop settings.
 * @param wb - PV2 absolute white balance, or null.
 * @param add - Attribute sink.
 */
function addTopLevel(
  s: ImageRecord["editSettings"],
  wb: ReturnType<typeof pv2WhiteBalanceToCrs> | null,
  add: (ns: "crs", key: string, value: string) => void
): void {
  add("crs", "Exposure2012", s.exposure.toFixed(2))
  for (const [key, field] of TOP_LEVEL_KEYS) {
    if (key === "Exposure2012") continue
    const value = wb && (key === "Temperature" || key === "Tint") ? wb[key] : (s[field] as number)
    add("crs", key, num(value))
  }
  if (wb) {
    add("crs", "WhiteBalance", wb.WhiteBalance)
    add("crs", "ProcessVersion", PV2_CRS_PROCESS_VERSION)
    add("crs", "CameraProfile", CRS_PROFILE_NAMES[s.cameraProfile.id])
  }
}

/**
 * Serializes an image's develop settings + rating/label as an XMP packet.
 * @param image - The photo record.
 * @returns The XMP packet.
 */
export function editSettingsToXmpString(image: ImageRecord): string {
  const s = image.editSettings
  const attrs: string[] = []
  /**
   * Adds one escaped XMP attribute.
   * @param ns - The namespace prefix.
   * @param key - The attribute name.
   * @param value - The unescaped value.
   */
  const add = (ns: "crs" | "xmp", key: string, value: string): void => {
    attrs.push(`${ns}:${key}="${escapeXml(value)}"`)
  }

  add("xmp", "Rating", String(image.rating))
  // `xmp:Label` is a standard text with five names that other tools read; a custom (hex) colour has no name there, so
  // it writes no `xmp:Label` (the colour stays in the catalog and the RONA sidecar).
  if (isPresetLabel(image.colorLabel)) add("xmp", "Label", capitalize(image.colorLabel))

  // PV2 RAW: absolute Kelvin/tint around the file's as-shot white, plus the XMP WB mode and process version.
  const wb = isPv2Raw(image) && image.asShot ? pv2WhiteBalanceToCrs(s.temp, s.tint, image.asShot) : null
  addTopLevel(s, wb, add)

  for (const [key, field] of SHARPEN_KEYS) add("crs", key, num(s.sharpening[field]))
  for (const [key, field] of NOISE_KEYS) add("crs", key, num(s.noiseReduction[field]))
  for (const [key, field] of GRAIN_KEYS) add("crs", key, num(s.grain[field]))
  for (const [key, field] of VIGNETTE_KEYS) add("crs", key, num(s.vignette[field]))

  add("crs", "ConvertToGrayscale", bool(s.monochrome))

  for (const range of COLOR_RANGES) {
    const color = capitalize(range)
    for (const [prefix, field] of HSL_PREFIXES) {
      add("crs", `${prefix}${color}`, num(s.hsl[range][field]))
    }
  }

  add("crs", "SplitToningShadowHue", num(s.colorGrading.shadows.hue))
  add("crs", "SplitToningShadowSaturation", num(s.colorGrading.shadows.sat))
  add("crs", "SplitToningHighlightHue", num(s.colorGrading.highlights.hue))
  add("crs", "SplitToningHighlightSaturation", num(s.colorGrading.highlights.sat))
  add("crs", "SplitToningBalance", num(s.colorGrading.balance))
  add("crs", "ColorGradeGlobalHue", num(s.colorGrading.global.hue))
  add("crs", "ColorGradeGlobalSat", num(s.colorGrading.global.sat))
  add("crs", "ColorGradeGlobalLum", num(s.colorGrading.global.lum))

  add("crs", "HasCrop", bool(s.crop.enabled))
  add("crs", "CropLeft", num(s.crop.rect.x))
  add("crs", "CropTop", num(s.crop.rect.y))
  add("crs", "CropRight", num(s.crop.rect.x + s.crop.rect.width))
  add("crs", "CropBottom", num(s.crop.rect.y + s.crop.rect.height))
  add("crs", "CropAngle", num(s.crop.angle))

  // Re-emit any camera-raw crs keys RONA doesn't model, captured at import — so
  // a round-trip through RONA and back keeps them (RONA's own keys win).
  // Structured Seq/Bag values (they carry child tags) round-trip verbatim as
  // child elements; simple values as attributes.
  const children = [
    ...(s.toneCurve ? emitToneCurve(s.toneCurve, add) : []),
    ...emitExtras(image.xmpExtra ?? {}, wb !== null, add)
  ]

  const openTag = [
    '  <rdf:Description rdf:about=""',
    `    xmlns:xmp="${XMP_NS}"`,
    `    xmlns:crs="${CRS_NS}"`,
    ...attrs.map(attr => `    ${attr}`)
  ]
  const description =
    children.length > 0 ? [...openTag, "  >", ...children, "  </rdf:Description>"] : [...openTag, "  />"]

  return [
    '<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>',
    '<x:xmpmeta xmlns:x="adobe:ns:meta/" x:xmptk="RONA">',
    ' <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">',
    ...description,
    " </rdf:RDF>",
    "</x:xmpmeta>",
    '<?xpacket end="w"?>',
    ""
  ].join("\n")
}
