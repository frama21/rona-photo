/** Fits a RAW's camera look outside Develop and stores it (ADR-0032), one fit per photo at a time. */
import type { ImageRecord } from "@/core/entities/image-record"
import type { LinearImage } from "@/core/color/types"
import { fitPhotoLook, hasLinearSource, shouldMatch } from "../helpers"
import { readImportPreview } from "./import-preview.service"
import type { PhotoLookIo } from "@/core/render/types"

/** Fits running per photo: the warm-up and the thumbnails may ask for the same one. */
const inflight = new Map<string, Promise<boolean>>()

/**
 * Fits a RAW's default profile to its camera preview and has the owner store the result. The photo open in Develop is
 * left to Develop.
 * @param image - The photo.
 * @param linear - Its linear source.
 * @param projectId - The project both were read from: nothing is stored once another one is open.
 * @param io - The owner's open project, editor state and record write.
 * @returns Whether the record changed.
 */
export function storePhotoLook(
  image: ImageRecord,
  linear: LinearImage,
  projectId: string | null,
  io: PhotoLookIo
): Promise<boolean> {
  if (!projectId || !shouldMatch(image) || io.openInDevelop(image)) return Promise.resolve(false)
  const key = `${projectId}:${image.id}`
  let run = inflight.get(key)
  if (!run) {
    run = (async () => {
      const preview = hasLinearSource(image) ? await readImportPreview(projectId, image) : null
      try {
        const look = await fitPhotoLook(image, linear, preview)
        if (look === undefined || io.openInDevelop(image)) return false
        if (io.projectId() !== projectId) return false
        return io.apply(image.id, look)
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
