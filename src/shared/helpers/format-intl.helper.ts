/**
 * Number for display in `locale` ("1.234,5" in Indonesian, "1,234.5" in English). Display only — stored values, history
 * labels and photographic notation (ƒ/2.8, 1/250s) stay locale-free. Callers pass the locale they got from `useLocale()`
 * so the React Compiler re-runs the call when the language changes.
 * @param value - The number.
 * @param locale - The display locale.
 * @param decimals - Fixed number of decimals.
 * @param grouping - Whether to group thousands.
 * @returns The formatted number.
 */
export function formatNumber(value: number, locale: string, decimals = 0, grouping = true): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    useGrouping: grouping
    // `|| 0` turns a rounded -0 into 0, so -0.3 at 0 decimals reads "0", not "-0".
  }).format(Number(value.toFixed(decimals)) || 0)
}

const RELATIVE_UNITS = [
  ["year", 31_536_000_000],
  ["month", 2_592_000_000],
  ["day", 86_400_000],
  ["hour", 3_600_000],
  ["minute", 60_000]
] as const

/**
 * "3 hours ago" / "3 jam yang lalu"; under a minute reads as "now" (`numeric: "auto"`).
 * @param iso - The past or future time, ISO 8601.
 * @param locale - The display locale.
 * @param now - The reference time in ms (injectable for tests).
 * @returns The relative time, or "—" for an invalid date.
 */
export function formatRelative(iso: string, locale: string, now = Date.now()): string {
  const diff = new Date(iso).getTime() - now
  if (Number.isNaN(diff)) return "—"
  const [unit, ms] = RELATIVE_UNITS.find(([, ms]) => Math.abs(diff) >= ms * 0.9) ?? RELATIVE_UNITS[4]
  return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(Math.round(diff / ms), unit)
}
