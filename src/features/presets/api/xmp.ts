/**
 * XMP sidecar & Lightroom preset interop (PRD FR-PRE-001, Phase 3).
 * Maps EditSettings to/from Adobe Camera Raw (crs:) keys so LUMEN edits can
 * round-trip with Lightroom via .xmp sidecars and .lrtemplate presets.
 */
import type { EditSettings } from "@engine/domain/edit-settings"
import { COLOR_RANGES, createDefaultEditSettings } from "@engine/domain/edit-settings"
import type { ImageRecord } from "@engine/domain/image-record"

const CRS_NS = "http://ns.adobe.com/camera-raw-settings/1.0/"
const XMP_NS = "http://ns.adobe.com/xap/1.0/"

/** Top-level numeric EditSettings fields ↔ crs keys. */
const TOP_LEVEL_KEYS: ReadonlyArray<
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

const SHARPEN_KEYS: ReadonlyArray<[string, keyof EditSettings["sharpening"]]> = [
  ["Sharpness", "amount"],
  ["SharpenRadius", "radius"],
  ["SharpenDetail", "detail"],
  ["SharpenEdgeMasking", "masking"]
]

const NOISE_KEYS: ReadonlyArray<[string, keyof EditSettings["noiseReduction"]]> = [
  ["LuminanceSmoothing", "luminance"],
  ["ColorNoiseReduction", "color"]
]

const GRAIN_KEYS: ReadonlyArray<[string, keyof EditSettings["grain"]]> = [
  ["GrainAmount", "amount"],
  ["GrainSize", "size"],
  ["GrainFrequency", "roughness"]
]

const VIGNETTE_KEYS: ReadonlyArray<[string, keyof EditSettings["vignette"]]> = [
  ["PostCropVignetteAmount", "amount"],
  ["PostCropVignetteMidpoint", "midpoint"],
  ["PostCropVignetteFeather", "feather"],
  ["PostCropVignetteRoundness", "roundness"]
]

const HSL_PREFIXES: ReadonlyArray<[prefix: string, field: "hue" | "sat" | "lum"]> = [
  ["HueAdjustment", "hue"],
  ["SaturationAdjustment", "sat"],
  ["LuminanceAdjustment", "lum"]
]

function capitalize(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1)
}

/**
 * Every crs key LUMEN maps itself. Anything outside this set that a Lightroom
 * sidecar carries (ProcessVersion, ToneCurve*, PointColor…) is stashed verbatim
 * on the image and re-emitted on write, so a LUMEN round-trip is non-lossy.
 */
const KNOWN_CRS_KEYS: ReadonlySet<string> = new Set<string>([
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

/** Compact decimal representation (avoids float noise like 0.30000000000000004). */
function num(value: number): string {
  return String(Math.round(value * 1e6) / 1e6)
}

function bool(value: boolean): string {
  return value ? "True" : "False"
}

function escapeXml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
}

// The rdf container tags a legitimate unmodeled Lightroom value nests (ToneCurve,
// PointColor are rdf:Seq/Bag/Alt of rdf:li). Deliberately EXCLUDES rdf:Description
// and the packet tags — those are what a breakout payload needs.
const SAFE_STRUCTURED_TAG = /^\/?(rdf:(?:Seq|Bag|Alt|li)|crs:[A-Za-z0-9_]+)(\s[^<>]*?)?\/?$/

/**
 * True only for a balanced fragment built from whitelisted rdf:/crs: container
 * tags — the shape a real Lightroom structured value has. A crafted sidecar
 * value (e.g. `x</crs:k></rdf:Description><rdf:Description crs:Exposure2012="9">`)
 * fails this, so it is escaped instead of re-emitted verbatim and cannot break
 * out of its element to inject XML into the .xmp LUMEN writes to the user's folder.
 */
function isStructuredCrsValue(value: string): boolean {
  let depth = 0
  for (const match of value.matchAll(/<([^>]*)>/g)) {
    const tag = match[1].trim()
    if (tag.startsWith("?") || tag.startsWith("!")) return false // PI / declaration / comment
    const selfClosing = tag.endsWith("/")
    if (!SAFE_STRUCTURED_TAG.test(tag)) return false
    if (tag.startsWith("/")) depth--
    else if (!selfClosing) depth++
    if (depth < 0) return false
  }
  return depth === 0
}

/** Inverse of escapeXml (plus apostrophe + numeric entities); &amp; decoded last. */
function unescapeXml(value: string): string {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, "&")
}

/** Serializes an image's develop settings + rating/label as an XMP packet. */
export function editSettingsToXmpString(image: ImageRecord): string {
  const s = image.editSettings
  const attrs: string[] = []
  const add = (ns: "crs" | "xmp", key: string, value: string): void => {
    attrs.push(`${ns}:${key}="${escapeXml(value)}"`)
  }

  add("xmp", "Rating", String(image.rating))
  if (image.colorLabel !== "none") {
    add("xmp", "Label", capitalize(image.colorLabel))
  }

  add("crs", "Exposure2012", s.exposure.toFixed(2))
  for (const [key, field] of TOP_LEVEL_KEYS) {
    if (key === "Exposure2012") continue
    add("crs", key, num(s[field] as number))
  }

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

  add("crs", "HasCrop", bool(s.crop.enabled))
  add("crs", "CropLeft", num(s.crop.rect.x))
  add("crs", "CropTop", num(s.crop.rect.y))
  add("crs", "CropRight", num(s.crop.rect.x + s.crop.rect.width))
  add("crs", "CropBottom", num(s.crop.rect.y + s.crop.rect.height))
  add("crs", "CropAngle", num(s.crop.angle))

  // Re-emit any Lightroom crs keys LUMEN doesn't model, captured at import — so
  // a Lightroom→LUMEN→Lightroom round-trip keeps them (LUMEN's own keys win).
  // Structured Seq/Bag values (they carry child tags) round-trip verbatim as
  // child elements; simple values as attributes.
  const children: string[] = []
  for (const [key, value] of Object.entries(image.xmpExtra ?? {})) {
    if (KNOWN_CRS_KEYS.has(key)) continue
    // Re-emit verbatim ONLY a value that validates as a safe rdf structured value;
    // anything else (incl. a breakout payload) goes through add(), which escapes it.
    if (value.includes("<") && isStructuredCrsValue(value)) {
      children.push(`   <crs:${key}>${value}</crs:${key}>`)
    } else {
      add("crs", key, value)
    }
  }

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
    '<x:xmpmeta xmlns:x="adobe:ns:meta/" x:xmptk="LUMEN">',
    ' <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">',
    ...description,
    " </rdf:RDF>",
    "</x:xmpmeta>",
    '<?xpacket end="w"?>',
    ""
  ].join("\n")
}

/** Extracts every crs:Key value from attribute AND element form. */
function collectNamespaceValues(text: string, ns: string): Record<string, string> {
  const values: Record<string, string> = {}
  const attrRe = new RegExp(`${ns}:([A-Za-z0-9_]+)\\s*=\\s*"([^"]*)"`, "g")
  for (const match of text.matchAll(attrRe)) {
    values[match[1]] = match[2]
  }
  // [\s\S]*? (not [^<]*?) so structured Seq/Bag values (Lightroom's ToneCurve*,
  // PointColor) are captured verbatim, not skipped for containing child tags.
  const elementRe = new RegExp(`<${ns}:([A-Za-z0-9_]+)>\\s*([\\s\\S]*?)\\s*</${ns}:\\1>`, "g")
  for (const match of text.matchAll(elementRe)) {
    if (!(match[1] in values)) values[match[1]] = match[2]
  }
  return values
}

function toNumber(raw: string | undefined): number | undefined {
  if (raw === undefined || raw.trim() === "") return undefined
  const value = Number(raw)
  return Number.isFinite(value) ? value : undefined
}

function toBoolean(raw: string | undefined): boolean | undefined {
  if (raw === undefined) return undefined
  if (/^true$/i.test(raw.trim())) return true
  if (/^false$/i.test(raw.trim())) return false
  return undefined
}

/**
 * Maps a bag of crs key → raw string values onto a Partial<EditSettings>.
 * Nested groups are emitted only when at least one of their keys is present,
 * with the remaining subkeys filled from defaults so partial application
 * stays safe.
 */
function crsValuesToSettings(values: Record<string, string>): Partial<EditSettings> {
  const defaults = createDefaultEditSettings()
  const settings: Partial<EditSettings> = {}

  for (const [key, field] of TOP_LEVEL_KEYS) {
    const value = toNumber(values[key])
    if (value !== undefined) settings[field] = value
  }

  const mono = toBoolean(values["ConvertToGrayscale"])
  if (mono !== undefined) settings.monochrome = mono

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

  // HSL / Color Mixer
  let hslFound = false
  const hsl = defaults.hsl
  for (const range of COLOR_RANGES) {
    const color = capitalize(range)
    for (const [prefix, field] of HSL_PREFIXES) {
      const value = toNumber(values[`${prefix}${color}`])
      if (value !== undefined) {
        hsl[range][field] = value
        hslFound = true
      }
    }
  }
  if (hslFound) settings.hsl = hsl

  // Split toning → color grading wheels
  const splitToning: Array<[string, () => void]> = [
    [
      "SplitToningShadowHue",
      () => (defaults.colorGrading.shadows.hue = toNumber(values["SplitToningShadowHue"])!)
    ],
    [
      "SplitToningShadowSaturation",
      () => (defaults.colorGrading.shadows.sat = toNumber(values["SplitToningShadowSaturation"])!)
    ],
    [
      "SplitToningHighlightHue",
      () => (defaults.colorGrading.highlights.hue = toNumber(values["SplitToningHighlightHue"])!)
    ],
    [
      "SplitToningHighlightSaturation",
      () => (defaults.colorGrading.highlights.sat = toNumber(values["SplitToningHighlightSaturation"])!)
    ],
    ["SplitToningBalance", () => (defaults.colorGrading.balance = toNumber(values["SplitToningBalance"])!)]
  ]
  let gradingFound = false
  for (const [key, apply] of splitToning) {
    if (toNumber(values[key]) !== undefined) {
      apply()
      gradingFound = true
    }
  }
  if (gradingFound) settings.colorGrading = defaults.colorGrading

  // Crop
  const hasCrop = toBoolean(values["HasCrop"])
  const cropLeft = toNumber(values["CropLeft"])
  const cropTop = toNumber(values["CropTop"])
  const cropRight = toNumber(values["CropRight"])
  const cropBottom = toNumber(values["CropBottom"])
  const cropAngle = toNumber(values["CropAngle"])
  const anyCrop =
    hasCrop !== undefined || [cropLeft, cropTop, cropRight, cropBottom, cropAngle].some(v => v !== undefined)
  if (anyCrop) {
    const x = cropLeft ?? 0
    const y = cropTop ?? 0
    settings.crop = {
      ...defaults.crop,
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

  return settings
}

/**
 * Parses an XMP packet (Lightroom sidecar or LUMEN-written) back into a
 * partial EditSettings plus rating/label. Tolerates missing keys and both
 * attribute form (crs:Key="v") and element form (<crs:Key>v</crs:Key>).
 */
export function parseXmpString(text: string): {
  settings: Partial<EditSettings>
  rating?: number
  label?: string
  /** crs keys LUMEN doesn't map, decoded, for lossless re-emit (`ImageRecord.xmpExtra`). */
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

/** Finds the `settings = { … }` block by brace counting (regex can't balance). */
function extractSettingsBlock(text: string): string | null {
  const start = text.search(/settings\s*=\s*\{/)
  if (start === -1) return null
  const open = text.indexOf("{", start)
  let depth = 0
  for (let i = open; i < text.length; i++) {
    if (text[i] === "{") depth++
    else if (text[i] === "}") {
      depth--
      if (depth === 0) return text.slice(open + 1, i)
    }
  }
  return null
}

/**
 * Parses a Lightroom .lrtemplate develop preset (a Lua table). Extracts the
 * title (`title = ZSTR "$$$/…=Name"`) and the numeric / boolean pairs inside
 * the `settings = { … }` block, mapped via the same crs keys (no prefix).
 */
export function parseLrtemplate(text: string): {
  name?: string
  settings: Partial<EditSettings>
} {
  let name: string | undefined
  const titleMatch = /title\s*=\s*ZSTR\s*"([^"]*)"/.exec(text)
  if (titleMatch) {
    const raw = titleMatch[1]
    // ZSTR strings look like "$$$/path/to/key=Display Name"
    const eq = raw.startsWith("$$$/") ? raw.indexOf("=") : -1
    name = (eq >= 0 ? raw.slice(eq + 1) : raw).trim() || undefined
  }

  const block = extractSettingsBlock(text)
  const values: Record<string, string> = {}
  if (block) {
    for (const match of block.matchAll(/([A-Za-z0-9_]+)\s*=\s*(-?\d+(?:\.\d+)?|true|false)\b/g)) {
      values[match[1]] = match[2]
    }
  }

  return { name, settings: crsValuesToSettings(values) }
}
