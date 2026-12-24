/**
 * The edit source of a non-RAW photo with more than 8 bits: a preview-sized display image, cached on disk in the
 * linear cache's place (a photo is either a RAW or this) and within the same byte budget.
 */

import { decodeDisplayImage } from "@/core/codecs/decode/services"
import { rasterFormat } from "@/core/codecs/decode/helpers"
import type { DecodeOptions } from "@/core/codecs/decode/types"
import { decodeDisplayCache, displayToRgba8, encodeDisplayCache } from "@/core/color/helpers"
import type { DisplayImage } from "@/core/color/types"
import type { ImageRecord } from "@/core/entities/image-record"
import { storage } from "@/core/storage/services"
import type { EditSource, EditSourceDeps } from "@/core/render/types"
import { linearPreviewAssetName } from "../helpers"
import { attachDisplayImage } from "./display-registry.service"

/** Photos found to hold 8 bits this session: their original is not decoded again just to learn that. */
const eightBit = new Set<string>()

/**
 * Whether a photo can have a display image at all.
 * @param image - The photo.
 * @returns True for a non-RAW, non-enhanced file in a format that holds more than 8 bits.
 */
function mayHaveDisplay(image: ImageRecord): boolean {
  return !image.isRaw && !image.enhanced && !image.unsupported && rasterFormat(image.fileName) !== null
}

/**
 * A photo's cached display image as a bitmap that carries it.
 * @param projectId - The project id.
 * @param image - The photo.
 * @returns The bitmap, or null when there is none.
 */
export async function readCachedDisplay(projectId: string, image: ImageRecord): Promise<ImageBitmap | null> {
  if (!mayHaveDisplay(image)) return null
  const blob = await storage.readAsset(projectId, "previews", linearPreviewAssetName(image), "preview")
  const display = blob ? await decodeDisplayCache(await blob.arrayBuffer()) : null
  if (!display) return null
  const bitmap = await createImageBitmap(new ImageData(displayToRgba8(display), display.width, display.height))
  attachDisplayImage(bitmap, display)
  return bitmap
}

/**
 * Writes a display image to the preview cache. Best effort: a failure only costs time next open.
 * @param deps - The loader's dependencies.
 * @param projectId - The project id.
 * @param image - The photo.
 * @param display - The preview-sized image.
 */
export async function cacheDisplay(
  deps: EditSourceDeps,
  projectId: string,
  image: ImageRecord,
  display: DisplayImage
): Promise<void> {
  try {
    const blob = await encodeDisplayCache(display)
    await storage.writeAsset(projectId, "previews", linearPreviewAssetName(image), blob, "preview")
    await deps.trimLinear(projectId, image.id)
  } catch {
    // See above.
  }
}

/**
 * A high-precision edit source from the cache, else from the original.
 * @param deps - The loader's dependencies.
 * @param projectId - The project id.
 * @param image - The photo.
 * @param opts - Cancellation and priority of a decode.
 * @returns The source, or null for an 8-bit photo (it then uses the stored preview, as before).
 */
export async function readDisplaySource(
  deps: EditSourceDeps,
  projectId: string,
  image: ImageRecord,
  opts: DecodeOptions = {}
): Promise<EditSource | null> {
  if (!mayHaveDisplay(image) || eightBit.has(image.id)) return null
  const cached = await readCachedDisplay(projectId, image)
  if (cached) {
    void deps.trimLinear(projectId, image.id)
    return { bitmap: cached }
  }
  const original = await deps.originalBlob(image)
  if (!original) return null
  const file = new File([original], image.fileName, { type: image.mimeType })
  const decoded = await decodeDisplayImage(file, rasterFormat(image.fileName)!, "full", deps.previewSize(), opts)
  if (!decoded?.display) {
    decoded?.bitmap.close()
    eightBit.add(image.id)
    return null
  }
  attachDisplayImage(decoded.bitmap, decoded.display)
  void cacheDisplay(deps, projectId, image, decoded.display)
  return { bitmap: decoded.bitmap }
}
