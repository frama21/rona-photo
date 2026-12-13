import { t } from "@/shared/i18n"

/**
 * A short duration, e.g. "40s" or "2m 5s".
 * @param ms - The duration in ms.
 * @returns The formatted duration.
 */
export function formatDuration(ms: number): string {
  const totalSeconds = Math.max(1, Math.round(ms / 1000))
  if (totalSeconds < 60) return `${totalSeconds}s`
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  if (minutes < 60) return seconds === 0 ? `${minutes}m` : `${minutes}m ${seconds}s`
  const hours = Math.floor(minutes / 60)
  return `${hours}h ${minutes % 60}m`
}

/**
 * "Exporting 3 of 12 — about 40s left" (UID §14.3, PRD FR-EXP-003 ETA). The estimate comes from measured
 * throughput over everything done so far, including the current photo's finished bands, so it settles within the
 * first photo instead of waiting for it to end; below 2 % done there is no ETA rather than a wild one.
 * @param current - The photo being exported (1-based).
 * @param total - Photos in the batch.
 * @param done - Photos done, fractional (bands of the current photo count).
 * @param elapsedMs - Time spent so far.
 * @returns The status label.
 */
export function etaLabel(current: number, total: number, done: number, elapsedMs: number): string {
  const cur = Math.min(current, total)
  if (done / total < 0.02 || done >= total) return t("export.progress.photo", { current: cur, total })
  const remaining = (elapsedMs / done) * (total - done)
  return t("export.progress.photo-eta", { current: cur, total, eta: formatDuration(remaining) })
}
