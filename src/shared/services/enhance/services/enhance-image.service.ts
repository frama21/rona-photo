/**
 * Enhancement pipeline (FR-AI-004/005): bakes ONE AI op — denoise OR
 * super-resolution — into a photo and emits a best-effort .DNG (see
 * `encodeDngBestEffort`). RAW-only. The result stays "raw" (isRaw) but with the
 * chosen enhancement already applied; an `enhanced` marker drives the badge.
 *
 * The app never re-decodes the synthetic DNG to display it — it writes the
 * enhanced pixels straight into the preview/thumbnail assets the viewer and
 * grid read from, so editing works even where the DNG couldn't be parsed back.
 * The DNG original is kept for download/interop.
 */

import { uuid } from "@/shared/helpers"
import { deepClone, errorMessage, serialQueue } from "@/core/helpers"
import { holdBitmap } from "@/core/render/services"
import { storage } from "@/core/storage/services"
import type { AssetKind, ThumbSize } from "@/core/storage/types"
import { DEFAULT_PREVIEW_RESOLUTION, PREVIEW_SIZES, THUMBNAIL_SIZES } from "@/app/config"
import { SOURCE_SIG, displayThumbName } from "@/shared/entities/image-record"
import type { EnhancementInfo, ImageRecord } from "@/shared/entities/image-record"
import { encodeDngBestEffort } from "@/core/codecs/encode/helpers"
import { computePHash, generateThumbnails } from "@/core/codecs/decode/helpers"
import type { ThumbnailResult } from "@/core/codecs/decode/types"
import { loadEditBitmap, evictEditBitmap } from "@/shared/services/catalog"
import { useAppStore } from "@/app/stores"
import {
  applyAINoiseReduction,
  applyAISuperResolution,
  EnhancementCancelledError,
  ModelMissingError
} from "@/core/ai/services"
import { emit } from "@/shared/events"
import type {
  BatchEnhanceResult,
  BatchRunOptions,
  EnhanceMode,
  EnhanceOption,
  EnhanceResult,
  ImageRunOptions
} from "@/shared/services/enhance/types"
import { DNG_PPI } from "@/shared/services/enhance/constants"

/**
 * A file name without its extension.
 * @param fileName - The file name.
 * @returns The name without extension.
 */
function stripExtension(fileName: string): string {
  const dot = fileName.lastIndexOf(".")
  return dot > 0 ? fileName.slice(0, dot) : fileName
}

/**
 * Enhanced photos are always RAW, so the demosaic-preview name applies.
 * @param id - The photo id.
 * @returns The preview file name.
 */
function previewName(id: string): string {
  return `${id}-demosaic.jpg`
}

/**
 * Where a display asset of an enhanced photo lives.
 * @param id - The photo's id.
 * @param size - The thumbnail size, or the editor preview.
 * @returns Its kind, file name and size folder.
 */
function displayAsset(id: string, size: ThumbnailResult["name"]): [AssetKind, string, ThumbSize] {
  const kind = size === "preview" ? "previews" : "thumbnails"
  return [kind, size === "preview" ? previewName(id) : `${id}.jpg`, size as ThumbSize]
}

/**
 * Writes the DNG original, then the three display thumbnails and the editor preview, as long as the result is wanted.
 * When it is not any more, everything is put back as it was.
 * @param projectId - The project id.
 * @param id - The photo's id.
 * @param files - Where the DNG goes (a path not in use), the DNG and the encoded thumbnails.
 * @param wanted - Whether the photo and its project are still there.
 * @returns True when the files are in place.
 */
async function writeEnhancedAssets(
  projectId: string,
  id: string,
  files: { relativePath: string; dng: Blob; thumbs: ThumbnailResult[] },
  wanted: () => boolean
): Promise<boolean> {
  const before: Array<Blob | null> = []
  if (wanted()) await storage.writeAsset(projectId, "originals", files.relativePath, files.dng)
  for (const { name, blob } of files.thumbs) {
    if (!wanted()) break
    const [kind, fileName, size] = displayAsset(id, name)
    before.push(await storage.readAsset(projectId, kind, fileName, size))
    await storage.writeAsset(projectId, kind, fileName, blob, size)
  }
  if (wanted()) return true
  await storage.deleteOriginal(projectId, files.relativePath)
  for (const [i, old] of before.entries()) {
    const [kind, fileName, size] = displayAsset(id, files.thumbs[i].name)
    if (old) await storage.writeAsset(projectId, kind, fileName, old, size)
    else await storage.deleteAsset(projectId, kind, fileName, size)
  }
  return false
}

/**
 * Neutralises the AI edit-settings so a baked enhancement can't double-apply.
 * @param image - The source photo.
 * @returns Its settings with the AI adjustments turned off.
 */
function bakedEditSettings(image: ImageRecord): ImageRecord["editSettings"] {
  return {
    ...deepClone(image.editSettings),
    aiNoiseReduction: { enabled: false, strength: 50 },
    aiSuperResolution: { enabled: false, scale: 1 }
  }
}

/** One photo at a time, also across two starts: the model saturates the CPU, and a second run builds on the first. */
const inTurn = serialQueue()

/**
 * Denoises or upscales one RAW photo with the on-device model and saves the result as a best-effort DNG, next to the original or replacing it.
 * The model runs for a while: the result goes to the project it was started in, onto the photo as it is by then.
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

    // Run the single selected AI op (throws ModelMissingError if not installed).
    const result =
      option.type === "denoise"
        ? await applyAINoiseReduction(source, option.strength ?? 50, run)
        : await applyAISuperResolution(source, option.scale ?? 2, run)

    const { width, height } = result
    const ctx = result.getContext("2d")
    if (!ctx) throw new Error("2D context unavailable for enhanced output")
    const rgba = ctx.getImageData(0, 0, width, height).data
    const dng = encodeDngBestEffort(rgba, width, height, DNG_PPI)

    // Regenerate display assets from the enhanced pixels.
    const rendered = await createImageBitmap(result)
    const previewResolution =
      useAppStore.getState().catalog.projectSettings.previewResolution || DEFAULT_PREVIEW_RESOLUTION
    const sizes = [
      ...THUMBNAIL_SIZES,
      ...PREVIEW_SIZES.map(s => ({ name: s.name, maxDimension: previewResolution }))
    ]
    const thumbs = await generateThumbnails(rendered, sizes)
    const phash = computePHash(rendered)
    rendered.close()

    if (!current()) return gone()
    const at = new Date().toISOString()
    const enhanced: EnhancementInfo = {
      type: option.type,
      ...(option.type === "denoise" ? { strength: option.strength ?? 50 } : { scale: option.scale ?? 2 }),
      sourceId: image.id,
      at
    }
    const enhancedName = `${stripExtension(image.fileName)} (Enhanced).dng`

    if (mode === "duplicate") {
      const newId = uuid()
      const relativePath = `${newId}.dng` // OPFS-stored, uniquely keyed by id
      const written = await writeEnhancedAssets(projectId, newId, { relativePath, dng, thumbs }, () => !!current())
      const latest = current()
      if (!written || !latest) return gone()

      const record: ImageRecord = {
        ...deepClone(latest),
        id: newId,
        fileName: enhancedName,
        relativePath,
        fileSize: dng.size,
        mimeType: "image/x-adobe-dng",
        dimensions: { width, height },
        importDate: at,
        editSettings: bakedEditSettings(latest),
        masks: [],
        snapshots: [],
        history: [],
        historyIndex: -1,
        phash,
        isRaw: true,
        unsupported: false,
        missing: false,
        processed: false,
        editedAt: undefined,
        enhanced
      }
      useAppStore.getState().catalog.addImages([record], projectId)
      return { ok: true, imageId: newId }
    }

    // --- replace -----------------------------------------------------------
    // Write the DNG to its OWN id-keyed OPFS path and repoint relativePath —
    // never overwrite the source original at image.relativePath (that would
    // destroy the full-resolution RAW, which the AI op only ever saw at preview
    // resolution). The source original is left intact.
    // An enhanced photo already lives in one of these two: the new DNG takes the other, so the old one is there until
    // the project is saved with the new path.
    const paths = [`${image.id}.dng`, `${image.id}-2.dng`]
    const replacePath = image.relativePath === paths[0] ? paths[1] : paths[0]
    const files = { relativePath: replacePath, dng, thumbs }
    const written = await writeEnhancedAssets(projectId, image.id, files, () => !!current())
    const latest = current()
    if (!written || !latest) return gone()
    /**
     * A part of the edit that starts over, unless the user changed it while the model ran.
     * @param key - The field.
     * @param fresh - Its value after the enhancement.
     * @returns The value to store.
     */
    const keepIfChanged = <K extends "masks" | "snapshots" | "processed" | "editedAt">(
      key: K,
      fresh: ImageRecord[K]
    ): ImageRecord[K] => (latest[key] === image[key] ? fresh : latest[key])
    const { catalog } = useAppStore.getState()
    const prevSig = catalog.thumbSigs[image.id]
    evictEditBitmap(image.id)
    catalog.updateImage(image.id, {
      fileName: enhancedName,
      relativePath: replacePath,
      mimeType: "image/x-adobe-dng",
      fileSize: dng.size,
      dimensions: { width, height },
      editSettings: bakedEditSettings(latest),
      masks: keepIfChanged("masks", []),
      snapshots: keepIfChanged("snapshots", []),
      history: [],
      historyIndex: -1,
      phash,
      isRaw: true,
      unsupported: false,
      missing: false,
      processed: keepIfChanged("processed", false),
      editedAt: keepIfChanged("editedAt", undefined),
      enhanced
    })
    // Point the grid at the fresh `${id}.jpg` and retire the stale generation.
    catalog.setThumbSig(image.id, SOURCE_SIG)
    if (prevSig && prevSig !== SOURCE_SIG) {
      await storage.deleteThumbGeneration(projectId, displayThumbName(image.id, prevSig))
    }
    // Develop reloads it if it is the photo being edited.
    emit("image-replaced", { id: image.id })

    return { ok: true, imageId: image.id }
  } catch (err) {
    if (err instanceof EnhancementCancelledError) return { ok: false, error: "cancelled" }
    if (err instanceof ModelMissingError) return { ok: false, error: "model-missing", modelName: err.modelName }
    return { ok: false, error: "failed", message: errorMessage(err) }
  } finally {
    release()
  }
}

/**
 * Runs {@link enhanceImage} over a batch (RAW-only callers pass RAW records).
 * Sequential — the tiled model already saturates the CPU, so parallelism would
 * only thrash. Aborts early on a missing model (every photo would fail the same
 * way) or on cancellation. UI concerns (status op, toasts, focus) belong to the
 * caller; progress is reported as one overall fraction spanning all photos+tiles.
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
  const succeeded: string[] = []
  let failed = 0
  const total = images.length
  const { projectId } = useAppStore.getState().catalog
  if (!projectId) return { succeeded, failed: total, modelMissing: false, cancelled: false }
  for (let i = 0; i < total; i++) {
    if (run.signal?.aborted) return { succeeded, failed, modelMissing: false, cancelled: true }
    run.onProgress?.(i / total, images[i].fileName)
    const result = await inTurn(() =>
      run.signal?.aborted
        ? Promise.resolve<EnhanceResult>({ ok: false, error: "cancelled" })
        : enhanceImage(projectId, images[i].id, option, mode, {
            signal: run.signal,
            onProgress: frac => run.onProgress?.((i + frac) / total, images[i].fileName)
          })
    )
    if (result.ok && result.imageId) {
      succeeded.push(result.imageId)
    } else if (result.error === "model-missing") {
      return { succeeded, failed, modelMissing: true, modelName: result.modelName, cancelled: false }
    } else if (result.error === "cancelled") {
      return { succeeded, failed, modelMissing: false, cancelled: true }
    } else {
      failed++
    }
  }
  run.onProgress?.(1, "")
  return { succeeded, failed, modelMissing: false, cancelled: false }
}
