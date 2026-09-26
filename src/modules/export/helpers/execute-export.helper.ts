import type { ExportSettings } from "@/shared/entities/preset"
import type { ImageRecord } from "@/shared/entities/image-record"
import { exportImages } from "../services/export.service"
import type { ExportDestination } from "@/modules/export/types/export.types"
import { toast } from "@/shared/components/ui"
import { t } from "@/shared/i18n"
import { errorMessage } from "@/core/helpers/error-message.helper"

/**
 * Runs the batch export in the background (the dialog closes first). Progress
 * and a ✕ to cancel live in the status bar (registered inside `exportImages`).
 * @param records - The photos to export.
 * @param settings - The export settings.
 * @param destination - Downloads, a folder, or next to the originals.
 */
export async function executeExport(
  records: ImageRecord[],
  settings: ExportSettings,
  destination: ExportDestination
): Promise<void> {
  try {
    const result = await exportImages(records, settings, destination)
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
