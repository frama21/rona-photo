import { announce } from "@/shared/components/a11y"
import { addFailedExport } from "@/shared/components/export-queue"
import { ensureHandlePermission } from "@/core/storage/helpers/filesystem-api.helpers"
import { recordError } from "@/shared/services/error-log.service"
import { errorMessage } from "@/core/helpers/error-message.helpers"
import { t } from "@/shared/i18n"
import type { ImageRecord } from "@/shared/entities/image-record"
import type { ExportBatch } from "../types/export.types"
import { ExportPhotoError } from "./export-photo-error.service"

/**
 * Records a failed photo.
 * @param batch - The batch.
 * @param image - The photo.
 * @param err - What went wrong.
 * @param sequence - The photo's `{Sequence}` number (kept for a retry).
 * @returns True when the batch must pause (the folder's permission lapsed mid-batch; the checkpoint lets the user
 *   resume after allowing it).
 */
export async function recordPhotoFailure(
  batch: ExportBatch,
  image: ImageRecord,
  err: unknown,
  sequence: number
): Promise<boolean> {
  const code = err instanceof ExportPhotoError ? err.code : "write"
  const { result, destination } = batch
  const reason = t(`export.failure.${code}`)
  result.failed.push({ fileName: image.fileName, reason, code, imageId: image.id, sequence })
  if (batch.share) addFailedExport(image.fileName, reason, image.id)
  announce(t("export.announce.photo-failed", { name: image.fileName, reason }), "assertive")
  if (
    code === "write" &&
    destination.directory &&
    !(await ensureHandlePermission(destination.directory, "readwrite", false))
  )
    return true
  if (!(err instanceof ExportPhotoError)) recordError(errorMessage(err))
  return false
}
