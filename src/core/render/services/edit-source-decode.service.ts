/**
 * Where an edit source comes from: the preview cache on disk (read and written), else a decode of the original.
 */

import { storage } from "@/core/storage/services"
import type { ImageRecord } from "@/core/entities/image-record"
import {
  decodeEnhancedDng,
  decodeImageFile,
  encodeLinearCacheOffThread,
  rawDecodeFailed
} from "@/core/codecs/decode/services"
import { linearToDisplayRgbaAsync } from "@/core/color/helpers"
import type { LinearImage } from "@/core/color/types"
import type { DecodeOptions } from "@/core/codecs/decode/types"
import { linearPreviewAssetName, previewAssetName } from "../helpers"
import { attachDisplayImage } from "./display-registry.service"
import { readDisplaySource } from "./display-source.service"
import type { EditSource, EditSourceDeps } from "@/core/render/types"

/**
 * The as-shot display rendering of a linear image as a bitmap, built in slices so the UI stays responsive.
 * @param linear - The linear image.
 * @returns The bitmap.
 */
export async function displayBitmapOf(linear: LinearImage): Promise<ImageBitmap> {
  return createImageBitmap(new ImageData(await linearToDisplayRgbaAsync(linear), linear.width, linear.height))
}

/**
 * Scales a bitmap down to the preview resolution (never up).
 * @param deps - The loader's dependencies.
 * @param bitmap - The decoded image.
 * @returns The scaled bitmap, or the input.
 */
async function downscale(deps: EditSourceDeps, bitmap: ImageBitmap): Promise<ImageBitmap> {
  const scale = Math.min(1, deps.previewSize() / Math.max(bitmap.width, bitmap.height))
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
 * @param deps - The loader's dependencies.
 * @param projectId - The project id.
 * @param image - The photo.
 * @param source - The demosaiced preview.
 * @param invalidate - Whether the thumbnail is re-rendered now (the warm-up does it once its colour match is in).
 */
export async function cachePreview(
  deps: EditSourceDeps,
  projectId: string,
  image: ImageRecord,
  source: EditSource,
  invalidate = true
): Promise<void> {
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
        await encodeLinearCacheOffThread(linear, { source: "ahd" }),
        "preview"
      )
      await deps.trimLinear(projectId, image.id) // within the byte budget on disk (ADR-0050)
    }
    await storage.writeAsset(projectId, "previews", previewAssetName(image), blob, "preview")
    // The RAW now has a demosaic to render thumbnails from; let a cold-RAW
    // thumbnail (still on the camera JPEG) heal to match Develop.
    if (invalidate) deps.thumbnails()?.invalidate(deps.record(image.id) ?? image)
  } catch {
    // Preview caching is best effort — a failure only costs time next open
  }
}

/**
 * A RAW's cached PV2 linear preview with its display rendering, or null when absent or unreadable.
 * @param deps - The loader's dependencies.
 * @param prefetched - Linear images read ahead, by photo id.
 * @param projectId - The project id.
 * @param image - The photo.
 * @returns The edit source, or null.
 */
async function readCachedLinear(
  deps: EditSourceDeps,
  prefetched: Map<string, LinearImage>,
  projectId: string,
  image: ImageRecord
): Promise<EditSource | null> {
  const linear = prefetched.get(image.id) ?? (await deps.loadLinear(projectId, image))
  prefetched.delete(image.id)
  if (!linear) return null
  return { bitmap: await displayBitmapOf(linear), linear }
}

/**
 * Decodes the photo's original: a PV2 RAW straight to a preview-sized linear image (area-averaged in linear
 * light), anything else to a downscaled bitmap.
 * @param deps - The loader's dependencies.
 * @param image - The photo.
 * @param original - The original file's bytes.
 * @param opts - Cancellation and priority of the decode.
 * @returns The edit source.
 */
async function decodeOriginal(
  deps: EditSourceDeps,
  image: ImageRecord,
  original: Blob,
  opts: DecodeOptions = {}
): Promise<EditSource> {
  if (image.enhanced) {
    // The synthetic .DNG is a TIFF, not a real raw — decode via the TIFF
    // path, never libraw (which would reject it).
    return { bitmap: await downscale(deps, await decodeEnhancedDng(original)) }
  }
  // 'full' forces the RAW demosaic path — matching the exporter
  const file = new File([original], image.fileName, { type: image.mimeType })
  const decoded = await decodeImageFile(file, "full", deps.previewSize(), {
    ...opts,
    photoId: image.isRaw ? image.id : undefined,
    asStored: !image.tiffManaged
  })
  if (image.isRaw) deps.setEmbeddedPreview(image.id, decoded.fromEmbeddedPreview === true)
  if (decoded.linear) return { bitmap: decoded.bitmap, linear: decoded.linear }
  if (decoded.display) {
    // Already at the preview size; scaling the bitmap would lose the half floats tied to it.
    attachDisplayImage(decoded.bitmap, decoded.display)
    return { bitmap: decoded.bitmap }
  }
  return { bitmap: await downscale(deps, decoded.bitmap) }
}

/**
 * The edit source from the preview cache: a PV2 RAW's linear preview, a high-precision photo's display image (decoded
 * and cached on a miss), else the display preview.
 * @param deps - The loader's dependencies.
 * @param prefetched - Linear images read ahead, by photo id.
 * @param projectId - The project id.
 * @param image - The photo.
 * @param linearMissing - The caller already found no linear cache: skip looking again.
 * @param opts - Cancellation and priority of a high-precision decode.
 * @returns The edit source, or null when nothing usable is cached.
 */
export async function readStoredPreview(
  deps: EditSourceDeps,
  prefetched: Map<string, LinearImage>,
  projectId: string,
  image: ImageRecord,
  linearMissing = false,
  opts: DecodeOptions = {}
): Promise<EditSource | null> {
  const display = await readDisplaySource(deps, projectId, image, { ...opts, asStored: !image.tiffManaged }).catch(
    () => null
  )
  if (display) return display
  if (image.isRaw && !image.enhanced && !linearMissing) {
    const linear = await readCachedLinear(deps, prefetched, projectId, image).catch(() => null)
    if (linear) return linear
  }
  // The stored preview of a RAW that fell back in an earlier session is only the camera's JPEG: decode it again.
  if (image.isRaw && image.fromEmbeddedPreview && !rawDecodeFailed(image.id) && (await deps.originalBlob(image)))
    return null
  const previewBlob = await storage.readAsset(projectId, "previews", previewAssetName(image), "preview")
  if (!previewBlob) return null
  return createImageBitmap(previewBlob).then(
    bitmap => ({ bitmap }),
    () => null
  )
}

/**
 * Decodes the original (caching a RAW's preview), or null when it is unsupported, missing or fails to decode.
 * @param deps - The loader's dependencies.
 * @param projectId - The project id.
 * @param image - The photo.
 * @param opts - Cancellation and priority of the decode.
 * @param cacheInBackground - False when the caller writes the cache itself (`cachePreview`).
 * @returns The edit source, or null.
 */
export async function decodeAndCache(
  deps: EditSourceDeps,
  projectId: string,
  image: ImageRecord,
  opts: DecodeOptions = {},
  cacheInBackground = true
): Promise<EditSource | null> {
  if (image.unsupported) return null
  const original = await deps.originalBlob(image)
  if (!original) return null
  try {
    const source = await decodeOriginal(deps, image, original, opts)
    // Written in the background: the photo is usable now, the cache only saves time on the next open. The bitmap is
    // drawn synchronously at the start of `cachePreview`, before anything can evict it.
    if (image.isRaw && cacheInBackground) void cachePreview(deps, projectId, image, source)
    return source
  } catch {
    return null
  }
}
