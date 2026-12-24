/**
 * Everything the worker needs for one photo, gathered on the main thread without decoding anything: the source file
 * itself (decoded in the worker, straight into its tile cache), masks, LUT, watermark and metadata.
 */

import { storage } from "@/core/storage/services"
import type { ImageRecord } from "@/core/entities/image-record"
import { rawDecodeFailed } from "@/core/codecs/decode/services"
import { canCopyOriginalExif, exifSourceFor, sourceFormatFor } from "@/core/export/helpers"
import type { ExportJobContext, PhotoExportJob, PhotoSources } from "@/core/export/types"
import { ExportPhotoError } from "./export-photo-error.service"

/**
 * The cached preview used when the original is unreachable — for RAW the demosaiced one the Develop view showed, so
 * the export still matches what the user saw (just at preview resolution).
 * @param image - The photo.
 * @param projectId - The project it belongs to.
 * @returns The preview, or null.
 */
async function loadPreviewFallback(image: ImageRecord, projectId: string): Promise<Blob | null> {
  const name = image.isRaw ? `${image.id}-demosaic.jpg` : `${image.id}.jpg`
  return (
    (await storage.readAsset(projectId, "previews", name, "preview")) ??
    (await storage.readAsset(projectId, "previews", `${image.id}.jpg`, "preview"))
  )
}

/**
 * Loads the bitmaps of the photo's AI masks.
 * @param image - The photo.
 * @param sources - Where the bitmaps are.
 * @returns One bitmap per AI mask that has one.
 */
async function loadAiMaskBitmaps(
  image: ImageRecord,
  sources: PhotoSources
): Promise<Array<{ id: string; bitmap: ImageBitmap }>> {
  const bitmaps: Array<{ id: string; bitmap: ImageBitmap }> = []
  for (const mask of image.masks) {
    if (mask.kind.startsWith("ai-") && "bitmapRef" in mask && mask.bitmapRef) {
      const bmp = await sources.maskBitmap(mask.bitmapRef)
      if (bmp) bitmaps.push({ id: mask.id, bitmap: bmp })
    }
  }
  return bitmaps
}

/**
 * One photo's job. AI-mask bitmaps are transferred; blobs are cloned (a Blob clone shares its data).
 * @param image - The photo.
 * @param context - The batch: its settings, id, device and sources.
 * @param target - Where the file goes.
 * @returns The job and the objects to transfer.
 */
export async function buildPhotoJob(
  image: ImageRecord,
  context: ExportJobContext,
  target: PhotoExportJob["target"]
): Promise<{ job: PhotoExportJob; transfer: Transferable[] }> {
  const { settings, jobId, projectId, sources } = context
  const original = await sources.original(image)
  const source = original ?? (await loadPreviewFallback(image, projectId))
  if (!source) throw new ExportPhotoError("decode")
  const aiMaskBitmaps = await loadAiMaskBitmaps(image, sources)
  const job: PhotoExportJob = {
    jobId,
    imageId: image.id,
    source,
    sourceName: original ? image.fileName : `${image.id}.jpg`,
    sourceFormat: sourceFormatFor(image, original !== null),
    skipRawDecode: rawDecodeFailed(image.id),
    asStored: !image.tiffManaged,
    sourceWidth: image.dimensions.width,
    sourceHeight: image.dimensions.height,
    editSettings: image.editSettings,
    masks: image.masks,
    aiMaskBitmaps,
    lut: await sources.lut(image.editSettings),
    watermarkBlob: await sources.watermark(),
    settings,
    grainSeed: sources.grainSeed(image),
    originalForExif: canCopyOriginalExif(settings, image.mimeType) && original ? original : null,
    exifSource: exifSourceFor(image, settings),
    gpuBackend: context.gpuBackend,
    sourcePpi: image.exif.ppi,
    hints: context.hints,
    target
  }
  return { job, transfer: aiMaskBitmaps.map(m => m.bitmap) }
}
