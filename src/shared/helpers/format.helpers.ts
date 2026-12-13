import { formatNumber } from "./format-intl.helpers"

export { formatNumber, formatRelative } from "./format-intl.helpers"

/**
 * Human-readable file size, e.g. "1.5 MB".
 * @param bytes - The size in bytes.
 * @param locale - The display locale.
 * @returns The formatted size, or "—" when invalid.
 */
export function formatBytes(bytes: number, locale = "en"): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—"
  if (bytes < 1024) return `${formatNumber(bytes, locale)} B`
  const units = ["KB", "MB", "GB", "TB"]
  let v = bytes
  let i = -1
  do {
    v /= 1024
    i++
  } while (v >= 1024 && i < units.length - 1)
  return `${formatNumber(v, locale, v >= 100 ? 0 : 1)} ${units[i]}`
}

/**
 * Date and time for display, e.g. "Sep 24, 2026, 13:05".
 * @param iso - The time, ISO 8601.
 * @param locale - The display locale.
 * @returns The formatted date, or "—" when missing or invalid.
 */
export function formatDate(iso: string | undefined, locale = "en"): string {
  if (!iso) return "—"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return "—"
  return d.toLocaleString(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  })
}

/**
 * e.g. 1/250s, 2s
 * @param seconds - The exposure time in seconds.
 * @returns The shutter speed, or "—" when unknown.
 */
export function formatShutter(seconds: number | undefined): string {
  if (!seconds || seconds <= 0) return "—"
  if (seconds >= 1) return `${seconds % 1 === 0 ? seconds : seconds.toFixed(1)}s`
  return `1/${Math.round(1 / seconds)}s`
}

/**
 * Aperture for display, e.g. "ƒ/2.8".
 * @param f - The f-number.
 * @returns The aperture, or "—" when unknown.
 */
export function formatAperture(f: number | undefined): string {
  if (!f || f <= 0) return "—"
  return `ƒ/${f % 1 === 0 ? f : f.toFixed(1)}`
}

/**
 * Focal length for display, e.g. "35mm".
 * @param mm - The focal length in millimetres.
 * @returns The focal length, or "—" when unknown.
 */
export function formatFocalLength(mm: number | undefined): string {
  return mm && mm > 0 ? `${Math.round(mm)}mm` : "—"
}

/**
 * Resolution in megapixels, e.g. "24.2 MP".
 * @param width - Width in pixels.
 * @param height - Height in pixels.
 * @param locale - The display locale.
 * @returns The formatted megapixels.
 */
export function formatMegapixels(width: number, height: number, locale = "en"): string {
  return `${formatNumber((width * height) / 1_000_000, locale, 1)} MP`
}

/**
 * Decimal coordinates with a hemisphere suffix, e.g. "8.409518° S, 115.188919° E".
 * @param coords - Latitude and longitude in decimal degrees.
 * @returns The formatted pair, or "—" when missing.
 */
export function formatCoordinates(coords: { lat: number; lng: number } | undefined): string {
  if (!coords || !Number.isFinite(coords.lat) || !Number.isFinite(coords.lng)) return "—"
  const lat = `${Math.abs(coords.lat).toFixed(6)}° ${coords.lat >= 0 ? "N" : "S"}`
  const lng = `${Math.abs(coords.lng).toFixed(6)}° ${coords.lng >= 0 ? "E" : "W"}`
  return `${lat}, ${lng}`
}

/**
 * Parses "lat, lng" as typed into the Location field. Accepts a comma or
 * whitespace separator and an optional N/S/E/W suffix, so a pair pasted from
 * Maps, from a GPS logger, or from our own display all round-trip.
 * Returns null when the text is not a usable pair; '' means "clear".
 * @param text - The typed or pasted text.
 * @returns The coordinates, or null when the text is not a valid pair.
 */
export function parseCoordinates(text: string): { lat: number; lng: number } | null {
  // Anchored so that trailing junk ("1, 2, 3") is rejected rather than
  // silently truncated to the first pair.
  // Whitespace runs collapse to one space and spaces around the comma drop first, so the pattern below never has
  // two adjacent whitespace quantifiers to backtrack between.
  const normalized = text
    .trim()
    .replaceAll("°", "")
    .replaceAll(/\s+/g, " ")
    .split(",")
    .map(part => part.trim())
    .join(",")
  const match = /^(-?\d+(?:\.\d+)?) ?([NS]?)[, ](-?\d+(?:\.\d+)?) ?([EW]?)$/i.exec(normalized)
  if (!match) return null

  /**
   * Applies a hemisphere suffix to a coordinate (S or W makes it negative).
   * @param value - The number as typed.
   * @param hemisphere - The optional N/S/E/W suffix.
   * @param negative - The suffix that means negative ("S" or "W").
   * @returns The signed coordinate.
   */
  const signed = (value: string, hemisphere: string | undefined, negative: string): number => {
    const n = Number(value)
    return hemisphere?.toUpperCase() === negative ? -Math.abs(n) : n
  }

  const lat = signed(match[1], match[2], "S")
  const lng = signed(match[3], match[4], "W")
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null
  return { lat, lng }
}

/**
 * Signed value, e.g. "+0.50", "-30". With `locale` it is for display; without, the ASCII form stored in history labels.
 * @param value - The number.
 * @param decimals - Fixed number of decimals.
 * @param locale - Display locale; omit for the stored ASCII form.
 * @returns The value with an explicit + for positives.
 */
export function formatSigned(value: number, decimals = 0, locale?: string): string {
  const s = locale ? formatNumber(value, locale, decimals) : value.toFixed(decimals)
  return value > 0 ? `+${s}` : s
}
