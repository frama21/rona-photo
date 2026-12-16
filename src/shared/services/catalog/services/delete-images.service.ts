/**
 * Permanent deletion of source files (PRD FR-META-003: "Option to permanently
 * delete rejected files from disk").
 *
 * With `eraseImage` of core/project this is the only code in RONA that destroys a user's original, so it is
 * deliberately separate from `catalog.removeImages` — that one only forgets a
 * photo, this one erases it. Callers must confirm with the user first; nothing
 * here asks.
 */

import { eraseImage } from "@/core/project/services"
import { DELETE_REFUSED } from "@/core/project/constants"
import { SIDECAR_EXTENSION } from "@/app/config"
import { useAppStore } from "@/app/stores"
import { getProjectDirHandle } from "./project-registry.service"
import { t } from "@/shared/i18n"
import { errorMessage } from "@/core/helpers"
import type { DeleteFromDiskResult } from "@/shared/services/catalog/types"

/**
 * Erases each image's source file, then drops it from the catalog. A record is
 * only removed once its file is actually gone: a photo left on disk but absent
 * from the catalog would silently reappear on the next folder scan, which
 * reads as "delete didn't work" long after the toast has gone.
 * @param ids - The photos to delete.
 * @returns How many were deleted, and the ones that failed.
 */
export async function deleteImagesFromDisk(ids: string[]): Promise<DeleteFromDiskResult> {
  const result: DeleteFromDiskResult = { deleted: 0, failed: [] }
  if (ids.length === 0) return result

  const state = useAppStore.getState()
  const { projectId, projectMode } = state.catalog
  if (!projectId) throw new Error("No project open")

  const targets = state.catalog.images.filter(img => ids.includes(img.id))
  if (targets.length === 0) return result

  const handle = projectMode === "directory" ? getProjectDirHandle(projectId) : null
  if (projectMode === "directory" && !handle) {
    throw new Error("The project folder is not connected — reopen the project first")
  }

  const opId = `delete-${Date.now()}`
  const status = useAppStore.getState().status
  status.startOperation(opId, t("operation.deleting", { count: targets.length }))

  const removedIds: string[] = []
  try {
    for (let i = 0; i < targets.length; i++) {
      const image = targets[i]
      try {
        await eraseImage(projectId, image, handle, state.catalog.thumbSigs[image.id], SIDECAR_EXTENSION)
        removedIds.push(image.id)
        result.deleted++
      } catch (err) {
        const why = errorMessage(err)
        const reason = why === DELETE_REFUSED ? "The browser refused to delete this file" : why
        result.failed.push({ fileName: image.fileName, reason })
      }
      useAppStore.getState().status.updateOperation(opId, Math.round(((i + 1) / targets.length) * 100))
    }
  } catch (err) {
    useAppStore.getState().status.failOperation(opId, errorMessage(err))
    throw err
  } finally {
    // Whatever was erased must leave the catalog, even if something unexpected threw mid-way.
    if (removedIds.length > 0) useAppStore.getState().catalog.removeImages(removedIds)
  }
  useAppStore.getState().status.completeOperation(opId)
  return result
}

/**
 * Ids of every photo currently flagged as a reject.
 * @returns The rejected photos' ids.
 */
export function rejectedImageIds(): string[] {
  return useAppStore
    .getState()
    .catalog.images.filter(img => img.flag === "reject")
    .map(img => img.id)
}
