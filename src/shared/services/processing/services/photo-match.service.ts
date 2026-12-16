/**
 * Photo match (ADR-0032), one path for Develop, the background warm-up and the thumbnails: whether a RAW still needs its
 * default profile fitted to its camera preview, the fit itself, and how its result lands on the photo's record.
 */
import type { ImageRecord } from "@/shared/entities/image-record"
import { isPv2Raw } from "@/shared/entities/image-record"
import { DEFAULT_CAMERA_PROFILE, type PhotoLook } from "@/shared/entities/edit-settings"
import type { LinearImage } from "@/core/color/types"
import { matchPhotoLook } from "@/core/color/profiles/helpers"
import { HISTORY_LIMIT } from "@/app/config"
import { useAppStore } from "@/app/stores"
import { hasLinearSource, readImportPreview } from "./import-preview.service"
import { deepClone } from "@/core/helpers"
import { uuid } from "@/shared/helpers"
import { MONOCHROME_FROM_CAMERA, PHOTO_MATCH_VERSION } from "@/shared/services/processing/constants"

/** Fits running per photo: the warm-up and the thumbnails may ask for the same one. */
const inflight = new Map<string, Promise<boolean>>()

/**
 * Whether a photo's colour match is still to be tried: a PV2 RAW on the default profile, never tried, with no match.
 * @param image - The photo.
 * @returns True when a fit should run.
 */
export function shouldMatch(image: ImageRecord): boolean {
  const profile = image.editSettings.cameraProfile
  return (
    isPv2Raw(image) &&
    (image.photoMatchVersion ?? 0) < PHOTO_MATCH_VERSION &&
    !profile.match &&
    profile.id === DEFAULT_CAMERA_PROFILE
  )
}

/**
 * Fits a RAW's default profile to its camera preview.
 * @param image - The photo.
 * @param linear - Its decoded linear image.
 * @param preview - The camera preview import stored (`loadImportPreview`), or null when there is none of its shape.
 * @returns The look; null when it was tried and found nothing; undefined when it was skipped.
 */
export async function fitPhotoLook(
  image: ImageRecord,
  linear: LinearImage,
  preview: ImageBitmap | null
): Promise<PhotoLook | null | undefined> {
  if (!shouldMatch(image)) return undefined
  const found = preview ? await matchPhotoLook(linear, preview).catch(() => null) : null
  return found ? { match: found.match, monochrome: found.monochrome } : null
}

/**
 * Writes a fit's result onto a record. The match is not an edit: no history step, no edit date, and the steps taken
 * before it get the same look. A black-and-white camera preview is followed as an edit, one history step the user can
 * undo back to colour. A record tried already is left alone (Develop and the warm-up may both have fitted it).
 * @param record - The record (a draft, mutated in place).
 * @param look - The fit's result, or null when nothing was found.
 * @returns Whether the record was changed.
 */
export function applyPhotoLookToRecord(record: ImageRecord, look: PhotoLook | null): boolean {
  if ((record.photoMatchVersion ?? 0) >= PHOTO_MATCH_VERSION) return false
  record.photoMatchVersion = PHOTO_MATCH_VERSION
  const match = look?.match
  if (match) {
    record.editSettings.cameraProfile.match = match
    for (const h of record.history)
      if (h.settings.cameraProfile.id === DEFAULT_CAMERA_PROFILE && !h.settings.cameraProfile.match)
        h.settings.cameraProfile.match = match
  }
  // A refit (an earlier version) never forces black and white again on a photo whose user took it back to colour.
  const alreadyFollowed = record.history.some(h => h.label === MONOCHROME_FROM_CAMERA)
  if (look?.monochrome && !record.editSettings.monochrome && !alreadyFollowed) {
    record.editSettings.monochrome = true
    record.processed = true
    record.editedAt = new Date().toISOString()
    record.history = record.history.slice(0, record.historyIndex + 1)
    record.history.push({
      id: uuid(),
      label: MONOCHROME_FROM_CAMERA,
      at: record.editedAt,
      settings: deepClone(record.editSettings),
      masks: deepClone(record.masks)
    })
    if (record.history.length > HISTORY_LIMIT) record.history = record.history.slice(-HISTORY_LIMIT)
    record.historyIndex = record.history.length - 1
  }
  return true
}

/**
 * Whether a photo is the one open in Develop. Develop fits that photo itself and keeps its settings in its own store, so
 * a record changed under it would be written over by the next edit.
 * @param image - The photo.
 * @returns True while Develop shows it.
 */
function openInDevelop(image: ImageRecord): boolean {
  const { ui, catalog } = useAppStore.getState()
  return ui.view === "develop" && catalog.activeImageId === image.id
}

/**
 * Fits a RAW's default profile to its camera preview and stores the result on its catalog record, outside Develop (the
 * warm-up, the thumbnails). One fit per photo at a time; the photo open in Develop is left to Develop.
 * @param image - The photo.
 * @param linear - Its linear source.
 * @param projectId - The project both were read from: nothing is stored once another one is open.
 * @returns Whether the record changed.
 */
export function storePhotoLook(
  image: ImageRecord,
  linear: LinearImage,
  projectId = useAppStore.getState().catalog.projectId
): Promise<boolean> {
  if (!projectId || !shouldMatch(image) || openInDevelop(image)) return Promise.resolve(false)
  const key = `${projectId}:${image.id}`
  let run = inflight.get(key)
  if (!run) {
    run = (async () => {
      const preview = hasLinearSource(image) ? await readImportPreview(projectId, image) : null
      try {
        const look = await fitPhotoLook(image, linear, preview)
        if (look === undefined || openInDevelop(image)) return false
        if (useAppStore.getState().catalog.projectId !== projectId) return false
        let changed = false
        useAppStore.setState(a => {
          const img = a.catalog.images.find(i => i.id === image.id)
          if (img) changed = applyPhotoLookToRecord(img, look)
        })
        return changed
      } finally {
        preview?.close()
      }
    })()
      .catch(() => false)
      .finally(() => inflight.delete(key))
    inflight.set(key, run)
  }
  return run
}
