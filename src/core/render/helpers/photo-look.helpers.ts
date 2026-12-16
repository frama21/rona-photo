/**
 * Photo match (ADR-0032), one set of rules for Develop, the background warm-up and the thumbnails: whether a RAW still
 * needs its default profile fitted to its camera preview, the fit itself, and how its result lands on the record.
 */
import type { ImageRecord } from "@/core/entities/image-record"
import { isPv2Raw } from "@/core/entities/image-record"
import { DEFAULT_CAMERA_PROFILE, type PhotoLook } from "@/core/entities/edit-settings"
import type { LinearImage } from "@/core/color/types"
import { matchPhotoLook } from "@/core/color/profiles/helpers"
import { commit } from "@/core/edit/helpers"
import { MONOCHROME_FROM_CAMERA, PHOTO_MATCH_VERSION } from "@/core/render/constants"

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
 * @param preview - The camera preview import stored (`readImportPreview`), or null when there is none of its shape.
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
 * @param newId - Makes the history step's id.
 * @returns Whether the record was changed.
 */
export function applyPhotoLook(record: ImageRecord, look: PhotoLook | null, newId: () => string): boolean {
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
    Object.assign(record, commit(record, MONOCHROME_FROM_CAMERA, { id: newId(), at: record.editedAt }))
  }
  return true
}
