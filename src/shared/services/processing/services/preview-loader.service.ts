/**
 * Loads the working bitmap for the Develop view (TDD §5.2 preview rendering).
 *
 * WYSIWYG rule: the preview must come from the SAME pixels the exporter starts
 * from, otherwise edits look different once exported. For RAW that means the
 * LibRaw demosaic — never the camera's embedded JPEG, which carries the
 * camera's own tone curve and would make the preview lie. The embedded JPEG is
 * still used for the fast import thumbnails; the first Develop open of a RAW
 * renders the demosaic once and caches a 1920px preview for later sessions.
 */

import { storage } from "@/core/storage/services/storage.service"
import { DEFAULT_PREVIEW_RESOLUTION } from "@/app/config/app.config"
import type { ImageRecord } from "@/shared/entities/image-record"
import { decodeImageFile } from "@/core/codecs/decode/services/decode-image.service"
import { getOriginalBlob } from "../../catalog/services/project.service"
import { useAppStore } from "@/app/stores"
import { previewAssetName } from "./preview-asset.service"
import { MAX_CACHED } from "@/shared/services/processing/constants/preview-loader.constant"

const bitmapCache = new Map<string, ImageBitmap>()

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
 * Caches the demosaiced preview so later opens skip the multi-second decode.
 * @param projectId - The project id.
 * @param image - The photo.
 * @param bitmap - The demosaiced preview.
 */
async function cachePreview(projectId: string, image: ImageRecord, bitmap: ImageBitmap): Promise<void> {
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
    canvas.getContext("2d", { alpha: false })!.drawImage(bitmap, 0, 0)
    const blob = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.92 })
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
 * The bitmap Develop edits: the cached preview, or a full decode of the original (cached afterwards).
 * @param image - The photo.
 * @returns The bitmap, or null when the photo can't be loaded.
 */
export async function loadEditBitmap(image: ImageRecord): Promise<ImageBitmap | null> {
  const cached = bitmapCache.get(image.id)
  if (cached) return cached

  const projectId = useAppStore.getState().catalog.projectId
  if (!projectId) return null

  let bitmap: ImageBitmap | null = null

  const previewBlob = await storage.readAsset(projectId, "previews", previewAssetName(image), "preview")
  if (previewBlob) {
    try {
      bitmap = await createImageBitmap(previewBlob)
    } catch {
      bitmap = null
    }
  }

  if (!bitmap && !image.unsupported) {
    const original = await getOriginalBlob(image)
    if (original) {
      try {
        let decodedBitmap: ImageBitmap
        if (image.enhanced) {
          // The synthetic .DNG is a TIFF, not a real raw — decode via the TIFF
          // path, never libraw (which would reject it).
          const { decodeEnhancedDng } = await import("@/core/codecs/decode/services/decode-image.service")
          decodedBitmap = await decodeEnhancedDng(original)
        } else {
          // 'full' forces the RAW demosaic path — matching the exporter
          const decoded = await decodeImageFile(
            new File([original], image.fileName, { type: image.mimeType }),
            "full"
          )
          decodedBitmap = decoded.bitmap
        }
        bitmap = await downscale(decodedBitmap)
        if (image.isRaw) await cachePreview(projectId, image, bitmap)
      } catch {
        bitmap = null
      }
    }
  }

  if (bitmap) {
    bitmapCache.set(image.id, bitmap)
    // LRU eviction (TDD §9.2 memory management)
    if (bitmapCache.size > MAX_CACHED) {
      const oldest = bitmapCache.keys().next().value as string
      bitmapCache.get(oldest)?.close()
      bitmapCache.delete(oldest)
    }
  }
  return bitmap
}

/**
 * Closes and forgets a photo's cached edit bitmap.
 * @param imageId - The photo id.
 */
export function evictEditBitmap(imageId: string): void {
  bitmapCache.get(imageId)?.close()
  bitmapCache.delete(imageId)
}
