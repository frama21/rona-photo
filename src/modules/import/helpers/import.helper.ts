import type { ImportSummary } from "@/shared/services/catalog"
import type { ScannedFile } from "@/core/storage/types/filesystem-api.types"
import type { t as Translate } from "@/shared/i18n"

/**
 * Appends newly added files, skipping ones already listed (same path and size).
 * @param prev - The files already listed.
 * @param next - The files just added.
 * @returns The merged list.
 */
export function dedupeMerge(prev: ScannedFile[], next: ScannedFile[]): ScannedFile[] {
  const seen = new Set(prev.map(f => `${f.relativePath}:${f.file.size}`))
  return [...prev, ...next.filter(f => !seen.has(`${f.relativePath}:${f.file.size}`))]
}

/**
 * The toast description for an import result: duplicates, unsupported files and errors.
 * @param summary - The import summary.
 * @param t - The translate function.
 * @returns The description.
 */
export function summaryDescription(summary: ImportSummary, t: typeof Translate): string {
  const parts: string[] = []
  if (summary.skippedDuplicates > 0) {
    parts.push(t("import.import-dialog.duplicates-skipped", { count: summary.skippedDuplicates }))
  }
  if (summary.rawCataloged > 0) {
    parts.push(t("import.import-dialog.raw-cataloged", { count: summary.rawCataloged }))
  }
  const otherUnsupported = summary.unsupported - summary.rawCataloged
  if (otherUnsupported > 0) {
    parts.push(t("import.import-dialog.unsupported-files", { count: otherUnsupported }))
  }
  if (summary.errors.length > 0) {
    // The first reason, so "1 failed" is not a dead end (a storage error, a corrupt file…)
    parts.push(t("import.import-dialog.failed-count", { count: summary.errors.length }), summary.errors[0].message)
  }
  return parts.join(" · ")
}
