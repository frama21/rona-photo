import type { ExportSettings } from "@/shared/entities/preset"
import type { ImageRecord } from "@/shared/entities/image-record"
import { exportImages, getLastExportFolder } from "../services/export.service"
import type { ExportDestination } from "@/modules/export/types/export.types"
import { toast } from "@/shared/components/ui"
import { t } from "@/shared/i18n"
import { errorMessage } from "@/core/helpers/error-message.helper"
import { useAppStore } from "@/app/stores"
import { ensureHandlePermission } from "@/core/storage/helpers/filesystem-api.helper"
import { readExportCheckpoint } from "../services/export-checkpoint.service"

/**
 * Runs the batch export in the background (the dialog closes first). Progress
 * and a ✕ to cancel live in the status bar (registered inside `exportImages`).
 * @param records - The photos to export.
 * @param settings - The export settings.
 * @param destination - Downloads, a folder, next to the originals, or the share queue.
 * @param resumeJobId - The interrupted batch being resumed, if any.
 */
export async function executeExport(
  records: ImageRecord[],
  settings: ExportSettings,
  destination: ExportDestination,
  resumeJobId?: string
): Promise<void> {
  try {
    const result = await exportImages(records, settings, destination, resumeJobId)
    if (result.paused) {
      toast({
        type: "warning",
        title: t("export.paused.title"),
        description: t("export.paused.note"),
        duration: 0,
        action: { label: t("export.resume.action"), onClick: () => void resumeAfterPause() }
      })
      return
    }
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
        description: result.failed[0]?.reason
      })
    } else {
      toast({
        type: "success",
        title: t("export.execute-export.exported", { count: result.exported })
      })
    }
    if (result.embeddedPreview)
      toast({
        type: "info",
        title: t("export.execute-export.embedded-preview", { count: result.embeddedPreview })
      })
  } catch (err) {
    toast({
      type: "error",
      title: t("export.execute-export.export-failed"),
      description: errorMessage(err)
    })
  }
}

/**
 * Continues a batch that paused because the folder's permission lapsed: asks for it again (inside the button's
 * gesture), then exports the remaining photos into the same batch.
 */
export async function resumeAfterPause(): Promise<void> {
  const cp = readExportCheckpoint()
  const directory = await getLastExportFolder()
  if (!cp || !directory || !(await ensureHandlePermission(directory, "readwrite"))) return
  const byId = new Map(useAppStore.getState().catalog.images.map(i => [i.id, i]))
  const records = cp.remaining.map(id => byId.get(id)).filter(r => r !== undefined)
  await executeExport(records, cp.settings, { kind: "folder", directory }, cp.jobId)
}
