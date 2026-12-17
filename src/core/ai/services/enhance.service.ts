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

import { deepClone, errorMessage, serialQueue } from "@/core/helpers"
import { storage } from "@/core/storage/services"
import type { AssetKind, ThumbSize } from "@/core/storage/types"
import { SOURCE_SIG, displayThumbName } from "@/core/entities/image-record"
import type { EnhancementInfo, ImageRecord } from "@/core/entities/image-record"
import { encodeDngBestEffort } from "@/core/codecs/encode/helpers"
import { computePHash, generateThumbnails } from "@/core/codecs/decode/helpers"
import type { ThumbnailResult } from "@/core/codecs/decode/types"
import { DNG_PPI } from "@/core/ai/constants"
import type {
  BakedOutput,
  BatchEnhanceResult,
  BatchRunOptions,
  EnhanceJob,
  EnhanceOption,
  EnhanceOutcome,
  EnhanceOwner,
  EnhanceResult,
  ImageRunOptions
} from "@/core/ai/types"
import {
  applyAINoiseReduction,
  applyAISuperResolution,
  EnhancementCancelledError,
  ModelMissingError
} from "./ai-image-ops.service"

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
 * The result when the photo's owner no longer has the photo.
 * @returns A fresh `gone` outcome.
 */
function gone(): EnhanceOutcome {
  return { ok: false, error: "gone" }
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
 * Runs the one selected AI op over the pixels (throws `ModelMissingError` when the model is not installed).
 * @param source - The photo's pixels.
 * @param option - Which op, with its strength or scale.
 * @param run - Progress callback and cancellation signal.
 * @returns The processed pixels.
 */
function runModel(source: ImageBitmap, option: EnhanceOption, run: ImageRunOptions): Promise<OffscreenCanvas> {
  return option.type === "denoise"
    ? applyAINoiseReduction(source, option.strength ?? 50, run)
    : applyAISuperResolution(source, option.scale ?? 2, run)
}

/**
 * Turns the processed pixels into the DNG and the display assets that go with it.
 * @param result - The processed pixels.
 * @param sizes - The thumbnail and preview sizes to rebuild.
 * @returns The DNG, the encoded thumbnails, the perceptual hash and the size.
 */
async function bakeOutput(result: OffscreenCanvas, sizes: EnhanceJob["sizes"]): Promise<BakedOutput> {
  const { width, height } = result
  const ctx = result.getContext("2d")
  if (!ctx) throw new Error("2D context unavailable for enhanced output")
  const rgba = ctx.getImageData(0, 0, width, height).data
  const dng = encodeDngBestEffort(rgba, width, height, DNG_PPI)

  // Regenerate display assets from the enhanced pixels.
  const rendered = await createImageBitmap(result)
  const thumbs = await generateThumbnails(rendered, sizes)
  const phash = computePHash(rendered)
  rendered.close()
  return { dng, thumbs, phash, width, height }
}

/**
 * The marker that tells which enhancement a photo carries.
 * @param job - The photo to enhance.
 * @returns The enhancement info to store on it.
 */
function enhancementInfo({ option, image, stamp }: EnhanceJob): EnhancementInfo {
  return {
    type: option.type,
    ...(option.type === "denoise" ? { strength: option.strength ?? 50 } : { scale: option.scale ?? 2 }),
    sourceId: image.id,
    at: stamp.at
  }
}

/**
 * The file name of the enhanced photo.
 * @param image - The source photo.
 * @returns Its name, as a DNG with the enhanced suffix.
 */
function enhancedFileName(image: ImageRecord): string {
  return `${stripExtension(image.fileName)} (Enhanced).dng`
}

/**
 * Whether the photo and its project are still there.
 * @param owner - The photo's owner.
 * @returns A check that says so.
 */
function stillThere(owner: EnhanceOwner): () => boolean {
  return () => !!owner.current()
}

/**
 * Adds the enhanced result as a new photo next to the original.
 * @param job - The photo to enhance.
 * @param owner - Reads and updates the photo's record.
 * @param baked - The enhanced DNG and display assets.
 * @returns `ok` with the new photo's id, or `gone`.
 */
async function addEnhancedDuplicate(
  job: EnhanceJob,
  owner: EnhanceOwner,
  baked: BakedOutput
): Promise<EnhanceOutcome> {
  const { id: newId, at } = job.stamp
  const { dng, thumbs, phash, width, height } = baked
  const relativePath = `${newId}.dng` // OPFS-stored, uniquely keyed by id
  const written = await writeEnhancedAssets(job.projectId, newId, { relativePath, dng, thumbs }, stillThere(owner))
  const latest = owner.current()
  if (!written || !latest) return gone()

  owner.add({
    ...deepClone(latest),
    id: newId,
    fileName: enhancedFileName(job.image),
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
    enhanced: enhancementInfo(job)
  })
  return { ok: true, imageId: newId }
}

/**
 * Replaces the original by the enhanced result. The DNG goes to its OWN id-keyed OPFS path and `relativePath` is
 * repointed: the source original is never overwritten (that would destroy the full-resolution RAW, which the AI op
 * only ever saw at preview resolution).
 * @param job - The photo to enhance.
 * @param owner - Reads and updates the photo's record.
 * @param baked - The enhanced DNG and display assets.
 * @returns `ok` with the photo's id, or `gone`.
 */
async function replaceWithEnhanced(
  job: EnhanceJob,
  owner: EnhanceOwner,
  baked: BakedOutput
): Promise<EnhanceOutcome> {
  const { projectId, image } = job
  const { dng, thumbs, phash, width, height } = baked
  // An enhanced photo already lives in one of these two: the new DNG takes the other, so the old one is there until
  // the project is saved with the new path.
  const paths = [`${image.id}.dng`, `${image.id}-2.dng`]
  const replacePath = image.relativePath === paths[0] ? paths[1] : paths[0]
  const files = { relativePath: replacePath, dng, thumbs }
  const written = await writeEnhancedAssets(projectId, image.id, files, stillThere(owner))
  const latest = owner.current()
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
  const prevSig = owner.replace({
    fileName: enhancedFileName(image),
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
    enhanced: enhancementInfo(job)
  })
  if (prevSig && prevSig !== SOURCE_SIG) {
    await storage.deleteThumbGeneration(projectId, displayThumbName(image.id, prevSig))
  }
  return { ok: true, imageId: image.id }
}

/**
 * Denoises or upscales one RAW photo with the on-device model and saves the result as a best-effort DNG, next to the
 * original or replacing it. The model runs for a while: the result is applied to the photo as it is by then, and
 * only while its owner still has it.
 * @param job - The photo, its pixels and what to do.
 * @param owner - Reads and updates the photo's record.
 * @param run - Progress callback and cancellation signal.
 * @returns `ok` with the new or updated photo's id, or the reason it failed.
 */
export async function enhancePhoto(
  job: EnhanceJob,
  owner: EnhanceOwner,
  run: ImageRunOptions = {}
): Promise<EnhanceOutcome> {
  try {
    const baked = await bakeOutput(await runModel(job.source, job.option, run), job.sizes)
    if (!owner.current()) return gone()
    return job.mode === "duplicate"
      ? await addEnhancedDuplicate(job, owner, baked)
      : await replaceWithEnhanced(job, owner, baked)
  } catch (err) {
    if (err instanceof EnhancementCancelledError) return { ok: false, error: "cancelled" }
    if (err instanceof ModelMissingError) return { ok: false, error: "model-missing", modelName: err.modelName }
    return { ok: false, error: "failed", message: errorMessage(err) }
  }
}

/** One photo at a time, also across two starts: the model saturates the CPU, and a second run builds on the first. */
const inTurn = serialQueue()

/**
 * Runs one enhancement after the other over a batch. Sequential — the tiled model already saturates the CPU, so
 * parallelism would only thrash. Aborts early on a missing model (every photo would fail the same way) or on
 * cancellation. Progress is one overall fraction spanning all photos and tiles.
 * @param images - The photos to enhance.
 * @param one - Enhances one photo.
 * @param run - Progress callbacks and cancellation signal.
 * @returns The results and errors per photo.
 */
export async function runEnhanceBatch(
  images: ReadonlyArray<Pick<ImageRecord, "id" | "fileName">>,
  one: (imageId: string, run: ImageRunOptions) => Promise<EnhanceResult>,
  run: BatchRunOptions = {}
): Promise<BatchEnhanceResult> {
  const succeeded: string[] = []
  let failed = 0
  const total = images.length
  for (let i = 0; i < total; i++) {
    if (run.signal?.aborted) return { succeeded, failed, modelMissing: false, cancelled: true }
    run.onProgress?.(i / total, images[i].fileName)
    const result = await inTurn(() =>
      run.signal?.aborted
        ? Promise.resolve<EnhanceResult>({ ok: false, error: "cancelled" })
        : one(images[i].id, {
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
