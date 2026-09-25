/** XML/XMP text helpers: escaping, structured-value whitelisting, namespace attribute collection (linear-time patterns, SRS-NFR-018). */

/**
 * Compact decimal representation (avoids float noise like 0.30000000000000004).
 * @param value - The number.
 * @returns The decimal text, at most 6 decimals.
 */
export function num(value: number): string {
  return String(Math.round(value * 1e6) / 1e6)
}

/**
 * XMP boolean text.
 * @param value - The boolean.
 * @returns `True` or `False`.
 */
export function bool(value: boolean): string {
  return value ? "True" : "False"
}

/**
 * Escapes text for an XML attribute or element.
 * @param value - The raw text.
 * @returns The escaped text.
 */
export function escapeXml(value: string): string {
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
 * @param value - The stored crs value.
 * @returns True when it is a safe structured value.
 */
export function isStructuredCrsValue(value: string): boolean {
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

/**
 * Inverse of escapeXml (plus apostrophe + numeric entities); &amp; decoded last.
 * @param value - The escaped text.
 * @returns The raw text.
 */
export function unescapeXml(value: string): string {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, "&")
}

/**
 * Extracts every crs:Key value from attribute AND element form.
 * @param text - The XMP packet.
 * @param ns - The namespace prefix, e.g. `crs`.
 * @returns Raw values by key.
 */
export function collectNamespaceValues(text: string, ns: string): Record<string, string> {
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

/**
 * A finite number from XMP text.
 * @param raw - The text value.
 * @returns The number, or undefined when missing or invalid.
 */
export function toNumber(raw: string | undefined): number | undefined {
  if (raw === undefined || raw.trim() === "") return undefined
  const value = Number(raw)
  return Number.isFinite(value) ? value : undefined
}

/**
 * A boolean from XMP text (`True`/`False`, any case).
 * @param raw - The text value.
 * @returns The boolean, or undefined when missing or invalid.
 */
export function toBoolean(raw: string | undefined): boolean | undefined {
  if (raw === undefined) return undefined
  if (/^true$/i.test(raw.trim())) return true
  if (/^false$/i.test(raw.trim())) return false
  return undefined
}
