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
import { uuid } from "@/shared/helpers/uuid.helper"
import { deepClone } from "@/core/helpers"
import { storage } from "@/core/storage/services/storage.service"
import { THUMBNAIL_SIZES, PREVIEW_SIZES, DEFAULT_PREVIEW_RESOLUTION } from "@/app/config/app.config"
import { SOURCE_SIG, displayThumbName } from "@/shared/entities/image-record"
import type { EnhancementInfo, EnhancementType, ImageRecord } from "@/shared/entities/image-record"
import { encodeDngBestEffort } from "@/core/codecs/encode/helpers/dng.helper"
import { computePHash } from "@/core/codecs/decode/helpers/phash.helper"
import { generateThumbnails, type ThumbnailResult } from "@/core/codecs/decode/helpers/thumbnail-generator.helper"
import { loadEditBitmap, evictEditBitmap } from "@/shared/services/catalog"
import { useAppStore } from "@/app/stores"
import {
  applyAINoiseReduction,
  applyAISuperResolution,
  EnhancementCancelledError,
  ModelMissingError
} from "@/core/ai/services/ai-image-ops.service"
import { errorMessage } from "@/core/helpers/error-message.helper"
import { emit } from "@/shared/events"

export type EnhanceMode = "duplicate" | "replace"

/** Per-image run controls: cancel + 0..1 tile progress for this photo. */
interface ImageRunOptions {
  signal?: AbortSignal
  onProgress?: (fraction: number) => void
}

export interface EnhanceOption {
  type: EnhancementType
  /** Denoise strength 0–100 (type === "denoise"). */
  strength?: number
  /** Super-resolution factor (type === "superres"). */
  scale?: 2 | 4
}

interface EnhanceResult {
  ok: boolean
  imageId?: string
  error?: "not-raw" | "no-source" | "model-missing" | "failed" | "cancelled"
  /** Missing model's name when error === "model-missing". */
  modelName?: string
  /** Failure detail when error === "failed". */
  message?: string
}

/** DNG output resolution stamp (cosmetic — these files carry no camera DPI). */
const DNG_PPI = 300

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
 * Writes the three display thumbnails + the editor preview + the DNG original.
 * @param projectId - The project id.
 * @param id - The new photo's id.
 * @param relativePath - Where the DNG goes.
 * @param thumbs - The encoded thumbnails.
 * @param dng - The enhanced DNG.
 */
async function writeEnhancedAssets(
  projectId: string,
  id: string,
  relativePath: string,
  thumbs: ThumbnailResult[],
  dng: Blob
): Promise<void> {
  for (const thumb of thumbs) {
    if (thumb.name === "preview") {
      await storage.writeAsset(projectId, "previews", previewName(id), thumb.blob, "preview")
    } else {
      await storage.writeAsset(projectId, "thumbnails", `${id}.jpg`, thumb.blob, thumb.name as "sm" | "md" | "lg")
    }
  }
  await storage.writeAsset(projectId, "originals", relativePath, dng)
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

/**
 * Denoises or upscales one RAW photo with the on-device model and saves the result as a best-effort DNG, next to the original or replacing it.
 * @param image - The RAW photo.
 * @param option - Denoise strength or super-resolution scale.
 * @param mode - Add a new photo or replace the original.
 * @param run - Progress callback and cancellation signal.
 * @returns `ok` with the new or updated record, or the reason it failed.
 */
async function enhanceImage(
  image: ImageRecord,
  option: EnhanceOption,
  mode: EnhanceMode,
  run: ImageRunOptions = {}
): Promise<EnhanceResult> {
  if (!image.isRaw) return { ok: false, error: "not-raw" }

  const { catalog } = useAppStore.getState()
  const projectId = catalog.projectId
  if (!projectId) return { ok: false, error: "no-source" }

  try {
    const source = await loadEditBitmap(image)
    if (!source) return { ok: false, error: "no-source" }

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
    const previewResolution = catalog.projectSettings.previewResolution || DEFAULT_PREVIEW_RESOLUTION
    const sizes = [
      ...THUMBNAIL_SIZES,
      ...PREVIEW_SIZES.map(s => ({ name: s.name, maxDimension: previewResolution }))
    ]
    const thumbs = await generateThumbnails(rendered, sizes)
    const phash = computePHash(rendered)
    rendered.close()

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
      await writeEnhancedAssets(projectId, newId, relativePath, thumbs, dng)

      const record: ImageRecord = {
        ...deepClone(image),
        id: newId,
        fileName: enhancedName,
        relativePath,
        fileSize: dng.size,
        mimeType: "image/x-adobe-dng",
        dimensions: { width, height },
        importDate: at,
        editSettings: bakedEditSettings(image),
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
      catalog.addImages([record])
      return { ok: true, imageId: newId }
    }

    // --- replace -----------------------------------------------------------
    // Write the DNG to its OWN id-keyed OPFS path and repoint relativePath —
    // never overwrite the source original at image.relativePath (that would
    // destroy the full-resolution RAW, which the AI op only ever saw at preview
    // resolution). The source original is left intact.
    const prevSig = catalog.thumbSigs[image.id]
    const replacePath = `${image.id}.dng`
    await writeEnhancedAssets(projectId, image.id, replacePath, thumbs, dng)
    evictEditBitmap(image.id)
    catalog.updateImage(image.id, {
      fileName: enhancedName,
      relativePath: replacePath,
      mimeType: "image/x-adobe-dng",
      fileSize: dng.size,
      dimensions: { width, height },
      editSettings: bakedEditSettings(image),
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
  }
}

interface BatchEnhanceResult {
  /** Ids of the images produced/updated (new ids for duplicate, same for replace). */
  succeeded: string[]
  failed: number
  /** True when a model was missing — the run aborts early (all photos would fail). */
  modelMissing: boolean
  modelName?: string
  /** True when the run was cancelled (partial results are still returned). */
  cancelled: boolean
}

/** Batch run controls: cancel + overall 0..1 progress with the current photo name. */
interface BatchRunOptions {
  signal?: AbortSignal
  onProgress?: (fraction: number, currentName: string) => void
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
  for (let i = 0; i < total; i++) {
    if (run.signal?.aborted) return { succeeded, failed, modelMissing: false, cancelled: true }
    run.onProgress?.(i / total, images[i].fileName)
    const result = await enhanceImage(images[i], option, mode, {
      signal: run.signal,
      onProgress: frac => run.onProgress?.((i + frac) / total, images[i].fileName)
    })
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
