import { useAppStore } from "@/app/stores"
import { toast } from "@/shared/components/ui"
import { t } from "@/shared/i18n"
import { addReadyExport } from "@/shared/components/export-queue"
import { EXPORT_OUT_DIR } from "@/core/storage/constants/export-scratch.constant"
import { readUnfinishedExport, clearExportRunning } from "@/shared/services/export-trace.service"
import { executeExport } from "../helpers/execute-export.helper"
import { getLastExportFolder } from "./export.service"
import { readExportCheckpoint, writeExportCheckpoint } from "./export-checkpoint.service"
import type { ExportCheckpoint } from "@/modules/export/types/export-checkpoint.types"
import type { ExportDestination } from "@/modules/export/types/export.types"

/**
 * Re-lists the files a resumed share batch had already finished, so they stay shareable.
 * @param jobId - The batch.
 */
async function restoreFinishedOutputs(jobId: string): Promise<void> {
  try {
    const out = await (await navigator.storage.getDirectory()).getDirectoryHandle(EXPORT_OUT_DIR)
    const dir = await out.getDirectoryHandle(jobId)
    for await (const handle of (
      dir as FileSystemDirectoryHandle & { values(): AsyncIterable<FileSystemHandle> }
    ).values())
      if (handle.kind === "file") addReadyExport(jobId, await (handle as FileSystemFileHandle).getFile())
  } catch {
    // Nothing finished yet, or no OPFS.
  }
}

/**
 * Resumes an interrupted batch from its first unfinished photo (which restarts from scratch). Runs from the toast's
 * button, so a folder's permission can be asked again.
 * @param cp - The checkpoint.
 */
async function resume(cp: ExportCheckpoint): Promise<void> {
  const byId = new Map(useAppStore.getState().catalog.images.map(i => [i.id, i]))
  const records = cp.remaining.map(id => byId.get(id)).filter(r => r !== undefined)
  if (records.length === 0) {
    writeExportCheckpoint(null)
    return
  }
  let destination: ExportDestination = { kind: cp.destinationKind }
  if (cp.destinationKind === "folder") destination = { kind: "folder", directory: await getLastExportFolder() }
  if (cp.destinationKind === "share") await restoreFinishedOutputs(cp.jobId)
  await executeExport(records, cp.settings, destination, cp.jobId)
}

/**
 * The checkpoint of a batch interrupted by a reload or a killed tab, if any (its finished outputs are kept by the
 * startup cleanup).
 * @returns The batch id, or null.
 */
export function pendingExportJobId(): string | null {
  return readExportCheckpoint()?.jobId ?? null
}

/**
 * Offers to resume an interrupted batch once its project is open again (once per page load). The notice includes
 * the last recorded phase, which Copy diagnostics can explain.
 */
export function watchExportResume(): void {
  const cp = readExportCheckpoint()
  if (!cp) return
  const marker = readUnfinishedExport()
  clearExportRunning()
  /**
   * Whether the batch's project is open.
   * @returns True when some remaining photo is in the catalog.
   */
  const ready = () => {
    const ids = new Set(useAppStore.getState().catalog.images.map(i => i.id))
    return cp.remaining.some(id => ids.has(id))
  }
  /** Shows the one-time resume notice. */
  const offer = (): void => {
    toast({
      type: "warning",
      title: t("export.resume.title"),
      description: [
        t("export.resume.note", { count: cp.remaining.length }),
        marker ? t("app.export-crash.note", { phase: marker.lastPhase ?? "start" }) : ""
      ]
        .filter(Boolean)
        .join(" "),
      duration: 0,
      action: { label: t("export.resume.action"), onClick: () => void resume(cp) }
    })
  }
  if (ready()) {
    offer()
    return
  }
  const stop = useAppStore.subscribe(() => {
    if (!ready()) return
    stop()
    offer()
  })
}
