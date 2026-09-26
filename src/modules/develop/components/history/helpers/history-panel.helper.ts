/**
 * Time of day for a history entry.
 * @param iso - The entry time, ISO 8601.
 * @param locale - The display locale.
 * @returns The time, or empty when invalid.
 */
export function timeOf(iso: string, locale: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString(locale)
}
