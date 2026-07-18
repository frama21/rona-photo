export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—"
  if (bytes < 1024) return `${bytes} B`
  const units = ["KB", "MB", "GB", "TB"]
  let v = bytes
  let i = -1
  do {
    v /= 1024
    i++
  } while (v >= 1024 && i < units.length - 1)
  return `${v.toFixed(v >= 100 ? 0 : 1)} ${units[i]}`
}

export function formatDate(iso: string | undefined): string {
  if (!iso) return "—"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return "—"
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  })
}

/** e.g. 1/250s, 2s */
export function formatShutter(seconds: number | undefined): string {
  if (!seconds || seconds <= 0) return "—"
  if (seconds >= 1) return `${seconds % 1 === 0 ? seconds : seconds.toFixed(1)}s`
  return `1/${Math.round(1 / seconds)}s`
}

export function formatAperture(f: number | undefined): string {
  return f && f > 0 ? `ƒ/${f % 1 === 0 ? f : f.toFixed(1)}` : "—"
}

export function formatFocalLength(mm: number | undefined): string {
  return mm && mm > 0 ? `${Math.round(mm)}mm` : "—"
}

export function formatMegapixels(width: number, height: number): string {
  return `${((width * height) / 1_000_000).toFixed(1)} MP`
}

/** Decimal coordinates with a hemisphere suffix, e.g. "8.409518° S, 115.188919° E". */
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
 */
export function parseCoordinates(text: string): { lat: number; lng: number } | null {
  // Anchored so that trailing junk ("1, 2, 3") is rejected rather than
  // silently truncated to the first pair.
  const match = /^(-?\d+(?:\.\d+)?)\s*([NS])?\s*(?:,\s*|\s+)(-?\d+(?:\.\d+)?)\s*([EW])?$/i.exec(
    text.trim().replace(/°/g, "")
  )
  if (!match) return null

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

/** Signed adjustment value for history labels, e.g. "+0.50", "-30". */
export function formatSigned(value: number, decimals = 0): string {
  const s = value.toFixed(decimals)
  return value > 0 ? `+${s}` : s
}
