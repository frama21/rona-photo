import type { ExportSettings } from "@/core/entities/preset"
import type { ImageRecord } from "@/core/entities/image-record"
import { exportImages, getLastExportFolder } from "../services/export.service"
import type { ExportDestination } from "@/features/export/types"
import { toast } from "@/shared/components/ui"
import { t } from "@/shared/i18n"
import { errorMessage } from "@/shared/helpers"
import { useAppStore } from "@/app/stores"
import { ensureHandlePermission } from "@/core/storage/helpers"
import { readExportCheckpoint } from "../services/export-checkpoint.service"
import { ensureDestinationAccess } from "../services/export-access.service"
import { setExportRetry } from "@/shared/components/export-queue"
import type { ExportCheckpoint, ExportResult } from "../types"

/**
 * Runs the batch export in the background (the dialog closes first). Progress
 * and a ✕ to cancel live in the status bar (registered inside `exportImages`).
 * @param records - The photos to export.
 * @param settings - The export settings.
 * @param destination - Downloads, a folder, next to the originals, or the share queue.
 * @param resumeJobId - The interrupted batch being resumed, if any.
 * @param sequenceOf - `{Sequence}` numbers fixed by an earlier run (a retry), so file names stay the same.
 * @param taken - Files an earlier run of the batch wrote: they are not written over.
 */
export async function executeExport(
  records: ImageRecord[],
  settings: ExportSettings,
  destination: ExportDestination,
  resumeJobId?: string,
  sequenceOf?: ReadonlyMap<string, number>,
  taken: readonly string[] = []
): Promise<void> {
  try {
    const result = await exportImages(records, settings, destination, resumeJobId, sequenceOf, taken)
    const written = [...taken, ...(result.written ?? []).map(w => w.path)]
    // The sheet's "Retry failed" (mobile) and the toast's both run the same retry; cleared when nothing failed.
    const retryable = result.failed.filter(f => f.code !== "missing-original")
    /**
     * Exports the failures again as a new batch.
     * @returns Nothing.
     */
    const retry = () => void retryFailed(retryable, settings, destination, written)
    setExportRetry(retryable.length > 0 && !result.cancelled ? retry : null)
    if (result.paused) {
      toast({
        type: "warning",
        title: t("export.paused.title"),
        description: t("export.paused.note"),
        duration: 0,
        action: {
          label: t("export.resume.action"),
          onClick: () => void resumeAfterPause(result.resume, destination)
        }
      })
      return
    }
    notifyOutcome(result, retryable, retry)
    notifyDifferences(result)
  } catch (err) {
    toast({
      type: "error",
      title: t("export.execute-export.export-failed"),
      description: errorMessage(err)
    })
  }
}

/**
 * Tells the user how the batch ended: cancelled, finished with failures (with a retry when some can be retried) or done.
 * @param result - The batch result.
 * @param retryable - The failures a retry can fix (missing originals cannot be retried).
 * @param retry - Runs the retry of those failures.
 */
function notifyOutcome(result: ExportResult, retryable: ExportResult["failed"], retry: () => void): void {
  if (result.cancelled) {
    toast({
      type: "info",
      title: t("export.execute-export.export-cancelled"),
      description:
        result.exported > 0
          ? t("export.execute-export.exported-before-cancel", { count: result.exported })
          : undefined
    })
  } else if (result.failed.length > 0) {
    toast({
      type: "warning",
      title: t("export.execute-export.exported-with-failures", {
        exported: result.exported,
        failed: result.failed.length
      }),
      description: result.failed[0]?.reason,
      // Stays until dismissed: it is the way to finish the batch. Missing originals cannot be retried.
      ...(retryable.length > 0 && {
        duration: 0,
        action: { label: t("export.retry.action", { count: retryable.length }), onClick: retry }
      })
    })
  } else {
    toast({
      type: "success",
      title: t("export.execute-export.exported", { count: result.exported })
    })
  }
}

/**
 * Warns about photos that differ from what Develop shows: they are never exported silently.
 * @param result - The batch result.
 */
function notifyDifferences(result: ExportResult): void {
  const notices = [
    ["embedded-preview", result.embeddedPreview],
    ["cpu-fallback", result.cpuFallback],
    ["match-missing", result.matchMissing]
  ] as const
  for (const [key, count] of notices)
    if (count) toast({ type: "warning", title: t(`export.execute-export.${key}`, { count }) })
}

/**
 * Continues a batch that paused because the folder's permission lapsed: asks for it again (inside the button's
 * gesture), then exports the remaining photos into the same batch.
 * @param left - What is left of the batch.
 * @param destination - Where the batch went.
 */
async function resumeAfterPause(
  left: ExportCheckpoint | undefined,
  destination: ExportDestination
): Promise<void> {
  const cp = left ?? readExportCheckpoint()
  const directory = destination.directory ?? (await getLastExportFolder())
  if (!cp || !directory || !(await ensureHandlePermission(directory, "readwrite"))) return
  const byId = new Map(useAppStore.getState().catalog.images.map(i => [i.id, i]))
  const records = cp.remaining.map(id => byId.get(id)).filter(r => r !== undefined)
  await executeExport(records, cp.settings, { kind: "folder", directory }, cp.jobId, undefined, cp.written)
}

/**
 * Exports again only the photos that failed, as a new batch: asks for the destination first (the click is the user
 * gesture the browser needs), looks the photos up again (any removed meanwhile are skipped) and keeps each one's
 * `{Sequence}` number, so the files that already succeeded are never overwritten.
 * @param failed - The failures to retry (`imageId` and `sequence` of each).
 * @param settings - The export settings of the batch.
 * @param destination - Where the batch went.
 * @param taken - The files the batch wrote.
 */
async function retryFailed(
  failed: ExportResult["failed"],
  settings: ExportSettings,
  destination: ExportDestination,
  taken: readonly string[]
): Promise<void> {
  const access = await ensureDestinationAccess(destination.kind, destination.directory ?? null)
  if (access === false) return
  const byId = new Map(useAppStore.getState().catalog.images.map(i => [i.id, i]))
  const records = failed.map(f => byId.get(f.imageId)).filter(r => r !== undefined)
  if (records.length === 0) return
  const sequenceOf = new Map(failed.map(f => [f.imageId, f.sequence]))
  await executeExport(
    records,
    settings,
    { kind: destination.kind, directory: access ?? destination.directory },
    undefined,
    sequenceOf,
    taken
  )
}
