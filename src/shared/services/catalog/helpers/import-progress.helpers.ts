import { t } from "@/shared/i18n"
import { ETA_MIN_DONE } from "@/shared/services/catalog/constants/import-images.constants"

/**
 * The status-bar label of a running import: how many photos are done and, once the pace is known, roughly how long
 * is left.
 * @param done - Photos processed so far.
 * @param total - Photos in the import.
 * @param elapsedMs - Time since the import started.
 * @returns The translated label.
 */
export function importProgressLabel(done: number, total: number, elapsedMs: number): string {
  if (done < ETA_MIN_DONE || done >= total) return t("import.import-dialog.importing-progress", { done, total })
  const seconds = Math.max(1, Math.round(((elapsedMs / done) * (total - done)) / 1000))
  return seconds < 90
    ? t("import.import-dialog.importing-progress-seconds", { done, total, seconds })
    : t("import.import-dialog.importing-progress-minutes", { done, total, minutes: Math.round(seconds / 60) })
}
