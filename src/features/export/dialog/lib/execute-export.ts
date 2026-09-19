import type { ExportSettings } from "@engine/domain/preset"
import type { ImageRecord } from "@engine/domain/image-record"
import { exportImages, type ExportDestination } from "../../api/export-service"
import { toast } from "@shared/ui"

/**
 * Runs the batch export in the background (the dialog closes first). Progress
 * and a ✕ to cancel live in the status bar (registered inside `exportImages`).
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
        title: "Export cancelled",
        description: result.exported > 0 ? `${result.exported} exported before cancelling.` : undefined
      })
    } else if (result.failed.length > 0) {
      toast({
        type: "warning",
        title: `Exported ${result.exported}, ${result.failed.length} failed`,
        description: result.failed[0]?.reason
      })
    } else {
      toast({
        type: "success",
        title: `Exported ${result.exported} photo${result.exported === 1 ? "" : "s"}`
      })
    }
  } catch (err) {
    toast({ type: "error", title: "Export failed", description: (err as Error).message })
  }
}
