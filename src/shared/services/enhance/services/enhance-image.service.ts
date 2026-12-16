/**
 * AI Enhance for the open project: finds the photo and its pixels, hands them to the engine (core/ai), and applies
 * the result to the store.
 */

import { uuid } from "@/shared/helpers"
import { errorMessage } from "@/core/helpers"
import { holdBitmap } from "@/core/render/services"
import { DEFAULT_PREVIEW_RESOLUTION, PREVIEW_SIZES, THUMBNAIL_SIZES } from "@/app/config"
import { SOURCE_SIG } from "@/core/entities/image-record"
import type { ImageRecord } from "@/core/entities/image-record"
import { loadEditBitmap, evictEditBitmap } from "@/shared/services/catalog"
import { useAppStore } from "@/app/stores"
import { enhancePhoto, runEnhanceBatch } from "@/core/ai/services"
import { emit } from "@/shared/events"
import type {
  BatchEnhanceResult,
  BatchRunOptions,
  EnhanceMode,
  EnhanceOption,
  EnhanceResult,
  ImageRunOptions
} from "@/shared/services/enhance/types"

/**
 * Enhances one photo of a project. The model runs for a while: the result goes to the project it was started in, onto
 * the photo as it is by then.
 * @param projectId - The project the photo belongs to.
 * @param imageId - The RAW photo.
 * @param option - Denoise strength or super-resolution scale.
 * @param mode - Add a new photo or replace the original.
 * @param run - Progress callback and cancellation signal.
 * @returns `ok` with the new or updated record, or the reason it failed.
 */
async function enhanceImage(
  projectId: string,
  imageId: string,
  option: EnhanceOption,
  mode: EnhanceMode,
  run: ImageRunOptions = {}
): Promise<EnhanceResult> {
  /**
   * The photo as it is now.
   * @returns The record, or undefined when it was removed or its project is not open any more.
   */
  const current = (): ImageRecord | undefined => {
    const { catalog } = useAppStore.getState()
    return catalog.projectId === projectId ? catalog.images.find(i => i.id === imageId) : undefined
  }
  /**
   * The outcome when the photo went away.
   * @returns Cancelled when the project was left, otherwise a missing source.
   */
  const gone = (): EnhanceResult => ({
    ok: false,
    error: useAppStore.getState().catalog.projectId === projectId ? "no-source" : "cancelled"
  })
  const image = current()
  if (!image) return gone()
  if (!image.isRaw) return { ok: false, error: "not-raw" }

  /**
   * Lets go of the source bitmap (set once it is held).
   * @returns Nothing.
   */
  let release: () => void = () => undefined
  try {
    const source = await loadEditBitmap(image)
    if (!source) return { ok: false, error: "no-source" }
    release = holdBitmap(source) // the preview cache may drop it while the model reads it

    const previewResolution =
      useAppStore.getState().catalog.projectSettings.previewResolution || DEFAULT_PREVIEW_RESOLUTION
    const sizes = [
      ...THUMBNAIL_SIZES,
      ...PREVIEW_SIZES.map(s => ({ name: s.name, maxDimension: previewResolution }))
    ]
    const stamp = { id: uuid(), at: new Date().toISOString() }
    const outcome = await enhancePhoto(
      { projectId, image, source, option, mode, sizes, stamp },
      {
        current,
        add: record => useAppStore.getState().catalog.addImages([record], projectId),
        replace: patch => {
          const { catalog } = useAppStore.getState()
          const prevSig = catalog.thumbSigs[imageId]
          evictEditBitmap(imageId)
          catalog.updateImage(imageId, patch)
          // Point the grid at the fresh `${id}.jpg`; the engine retires the stale generation.
          catalog.setThumbSig(imageId, SOURCE_SIG)
          return prevSig
        }
      },
      run
    )
    const { error } = outcome
    if (error === "gone") return gone()
    // Develop reloads it if it is the photo being edited.
    if (outcome.ok && mode === "replace") emit("image-replaced", { id: imageId })
    return { ...outcome, error }
  } catch (err) {
    return { ok: false, error: "failed", message: errorMessage(err) }
  } finally {
    release()
  }
}

/**
 * Runs {@link enhanceImage} over a batch (RAW-only callers pass RAW records), one photo at a time. UI concerns
 * (status op, toasts, focus) belong to the caller.
 * @param images - The photos to enhance.
 * @param option - Denoise strength or super-resolution scale.
 * @param mode - Add new photos or replace the originals.
 * @param run - Progress callbacks and cancellation signal.
 * @returns The results and errors per photo.
 */
export async function enhanceImages(
  images: ImageRecord[],
  option: EnhanceOption,
  mode: EnhanceMode,
  run: BatchRunOptions = {}
): Promise<BatchEnhanceResult> {
  const { projectId } = useAppStore.getState().catalog
  if (!projectId) return { succeeded: [], failed: images.length, modelMissing: false, cancelled: false }
  return runEnhanceBatch(images, (id, one) => enhanceImage(projectId, id, option, mode, one), run)
}
