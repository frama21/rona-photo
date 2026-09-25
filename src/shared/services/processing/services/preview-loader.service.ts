/**
 * Loads the working bitmap for the Develop view (TDD §5.2 preview rendering).
 *
 * WYSIWYG rule: the preview must come from the SAME pixels the exporter starts
 * from, otherwise edits look different once exported. For RAW that means the
 * LibRaw demosaic — never the camera's embedded JPEG, which carries the
 * camera's own tone curve and would make the preview lie. The first Develop open
 * of a RAW decodes it once (PV2, ADR-0022: to a linear half-float image at the
 * preview resolution) and caches both that linear source and a display JPEG.
 */

import { storage } from "@/core/storage/services/storage.service"
import { DEFAULT_PREVIEW_RESOLUTION } from "@/app/config/app.config"
import type { ImageRecord } from "@/shared/entities/image-record"
import { decodeImageFile } from "@/core/codecs/decode/services/decode-image.service"
import { getOriginalBlob } from "../../catalog/services/project.service"
import { useAppStore } from "@/app/stores"
import { linearPreviewAssetName, previewAssetName } from "./preview-asset.service"
import {
  decodeLinearCache,
  encodeLinearCache,
  linearToDisplayRgba
} from "@/core/color/helpers/linear-image.helper"
import type { EditSource } from "@/shared/services/processing/types/preview-loader.types"
import { MAX_CACHED } from "@/shared/services/processing/constants/preview-loader.constant"

const sourceCache = new Map<string, EditSource>()

/**
 * Long edge for generated previews — follows Settings ▸ Preview resolution.
 * @returns The long edge in pixels.
 */
function previewMaxDimension(): number {
  return useAppStore.getState().catalog.projectSettings.previewResolution || DEFAULT_PREVIEW_RESOLUTION
}

/**
 * Scales a bitmap down to the preview resolution (never up).
 * @param bitmap - The decoded image.
 * @returns The scaled bitmap, or the input.
 */
async function downscale(bitmap: ImageBitmap): Promise<ImageBitmap> {
  const scale = Math.min(1, previewMaxDimension() / Math.max(bitmap.width, bitmap.height))
  if (scale >= 1) return bitmap
  const resized = await createImageBitmap(bitmap, {
    resizeWidth: Math.round(bitmap.width * scale),
    resizeHeight: Math.round(bitmap.height * scale),
    resizeQuality: "high"
  })
  bitmap.close()
  return resized
}

/**
 * Caches the demosaiced preview (and, PV2, its linear source) so later opens skip the multi-second decode.
 * @param projectId - The project id.
 * @param image - The photo.
 * @param source - The demosaiced preview.
 */
async function cachePreview(projectId: string, image: ImageRecord, source: EditSource): Promise<void> {
  try {
    const { bitmap, linear } = source
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
    canvas.getContext("2d", { alpha: false })!.drawImage(bitmap, 0, 0)
    const blob = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.92 })
    if (linear) {
      await storage.writeAsset(
        projectId,
        "previews",
        linearPreviewAssetName(image),
        encodeLinearCache(linear),
        "preview"
      )
    }
    await storage.writeAsset(projectId, "previews", previewAssetName(image), blob, "preview")
    // The RAW now has a demosaic to render thumbnails from; let a cold-RAW
    // thumbnail (still on the camera JPEG) heal to match Develop.
    const { invalidateThumbnail } = await import("./thumbnail.service")
    invalidateThumbnail(image)
  } catch {
    // Preview caching is best effort — a failure only costs time next open
  }
}

/**
 * A RAW's cached PV2 linear preview with its display rendering, or null when absent or unreadable.
 * @param projectId - The project id.
 * @param image - The photo.
 * @returns The edit source, or null.
 */
async function readCachedLinear(projectId: string, image: ImageRecord): Promise<EditSource | null> {
  const blob = await storage.readAsset(projectId, "previews", linearPreviewAssetName(image), "preview")
  const linear = blob ? decodeLinearCache(await blob.arrayBuffer()) : null
  if (!linear) return null
  const bitmap = await createImageBitmap(new ImageData(linearToDisplayRgba(linear), linear.width, linear.height))
  return { bitmap, linear }
}

/**
 * Decodes the photo's original: a PV2 RAW straight to a preview-sized linear image (area-averaged in linear
 * light), anything else to a downscaled bitmap.
 * @param image - The photo.
 * @param original - The original file's bytes.
 * @returns The edit source.
 */
async function decodeOriginal(image: ImageRecord, original: Blob): Promise<EditSource> {
  if (image.enhanced) {
    // The synthetic .DNG is a TIFF, not a real raw — decode via the TIFF
    // path, never libraw (which would reject it).
    const { decodeEnhancedDng } = await import("@/core/codecs/decode/services/decode-image.service")
    return { bitmap: await downscale(await decodeEnhancedDng(original)) }
  }
  // 'full' forces the RAW demosaic path — matching the exporter
  const file = new File([original], image.fileName, { type: image.mimeType })
  const decoded = await decodeImageFile(file, "full", previewMaxDimension())
  if (decoded.linear) return { bitmap: decoded.bitmap, linear: decoded.linear }
  return { bitmap: await downscale(decoded.bitmap) }
}

/**
 * What Develop edits: for a PV2 RAW the linear image plus its as-shot display bitmap, otherwise the bitmap. Read
 * from the preview cache, or decoded from the original (then cached).
 * @param image - The photo.
 * @returns The edit source, or null when the photo can't be loaded.
 */
export async function loadEditSource(image: ImageRecord): Promise<EditSource | null> {
  const cached = sourceCache.get(image.id)
  if (cached) return cached

  const projectId = useAppStore.getState().catalog.projectId
  if (!projectId) return null

  let source: EditSource | null = null
  const rawPv2 = image.isRaw && !image.enhanced
  if (rawPv2) source = await readCachedLinear(projectId, image).catch(() => null)

  if (!source) {
    const previewBlob = await storage.readAsset(projectId, "previews", previewAssetName(image), "preview")
    if (previewBlob)
      source = await createImageBitmap(previewBlob).then(
        bitmap => ({ bitmap }),
        () => null
      )
  }

  if (!source && !image.unsupported) {
    const original = await getOriginalBlob(image)
    if (original) {
      try {
        source = await decodeOriginal(image, original)
        if (image.isRaw) await cachePreview(projectId, image, source)
      } catch {
        source = null
      }
    }
  }

  if (source) {
    // A RAW imported before PV2 learns its as-shot white on its first PV2 decode (Temp/Tint display, XMP).
    const color = source.linear?.color
    if (color && !image.asShot)
      useAppStore.getState().catalog.updateImage(image.id, {
        asShot: { kelvin: color.asShotKelvin, tint: color.asShotTint }
      })
    sourceCache.set(image.id, source)
    // LRU eviction (TDD §9.2 memory management)
    if (sourceCache.size > MAX_CACHED) {
      const oldest = sourceCache.keys().next().value as string
      sourceCache.get(oldest)?.bitmap.close()
      sourceCache.delete(oldest)
    }
  }
  return source
}

/**
 * The bitmap Develop's 8-bit consumers use (AI masks, Auto, geometry): for a PV2 RAW, its as-shot display rendering.
 * @param image - The photo.
 * @returns The bitmap, or null when the photo can't be loaded.
 */
export async function loadEditBitmap(image: ImageRecord): Promise<ImageBitmap | null> {
  return (await loadEditSource(image))?.bitmap ?? null
}

/**
 * Closes and forgets a photo's cached edit source.
 * @param imageId - The photo id.
 */
export function evictEditBitmap(imageId: string): void {
  sourceCache.get(imageId)?.bitmap.close()
  sourceCache.delete(imageId)
}
