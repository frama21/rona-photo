/**
 * On-demand small previews of arbitrary edit settings for one image — used by
 * preset swatches (FR-PRE-001) and history-state thumbnails (FR-HIS-001). Uses
 * its OWN lazily-created offscreen renderer so it never contends with the live
 * pipeline or the thumbnail-regen renderer, and serializes renders on a queue
 * (the renderer + its canvas are shared across calls). Returns a JPEG data URL
 * for easy <img src=> use + string caching by the caller.
 */

import type { Renderer } from "@/core/render/types"
import { createRendererLease, holdBitmap } from "@/core/render/services"
import { serialQueue } from "@/core/helpers"
import { renderRecordToCanvas } from "./render-image.service"
import { loadEditSource } from "./preview-loader.service"
import { previewAssetName } from "./preview-asset.service"
import { storage } from "@/core/storage/services"
import { useAppStore } from "@/app/stores"
import type { ImageRecord } from "@/shared/entities/image-record"
import { keepPhotoMatch, type EditSettings } from "@/shared/entities/edit-settings"
import type { Mask } from "@/shared/entities/masks"
import { CAPTURE, SMALL_SOURCE } from "@/shared/services/processing/constants"

const lease = createRendererLease({
  width: CAPTURE,
  height: CAPTURE,
  preference: () => useAppStore.getState().ui.gpuBackend
})
/** Small LRU of decoded preview bitmaps keyed by image id. */
const sourceCache = new Map<string, ImageBitmap>()
const queue = serialQueue()

/**
 * The shared offscreen renderer for previews.
 * @returns The renderer, or null.
 */
const ensureRenderer = (): Promise<Renderer | null> => lease.acquire()

/**
 * The (cached) source bitmap for a preview render.
 * @param image - The photo.
 * @param small - Use a downscaled source.
 * @returns The bitmap, or null.
 */
async function sourceFor(image: ImageRecord, small: boolean): Promise<ImageBitmap | null> {
  const key = small ? `${image.id}:small` : image.id
  const cached = sourceCache.get(key)
  if (cached) return cached
  let bmp: ImageBitmap
  if (small) {
    // Tiny outputs don't need the full preview re-uploaded to the GPU on every call: scale it down once.
    const full = await sourceFor(image, false)
    if (!full) return null
    const scale = Math.min(1, SMALL_SOURCE / Math.max(full.width, full.height))
    bmp = await createImageBitmap(full, {
      resizeWidth: Math.max(1, Math.round(full.width * scale)),
      resizeHeight: Math.max(1, Math.round(full.height * scale)),
      resizeQuality: "medium"
    })
  } else {
    const projectId = useAppStore.getState().catalog.projectId
    if (!projectId) return null
    const blob = await storage.readAsset(projectId, "previews", previewAssetName(image), "preview")
    if (!blob) return null
    try {
      bmp = await createImageBitmap(blob)
    } catch {
      return null
    }
  }
  sourceCache.set(key, bmp)
  if (sourceCache.size > 8) {
    const oldest = sourceCache.keys().next().value as string
    sourceCache.get(oldest)?.close()
    sourceCache.delete(oldest)
  }
  return bmp
}

/**
 * Reads a blob as a data URL.
 * @param blob - The blob.
 * @returns The data URL.
 */
async function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader()
    fr.onload = () => resolve(fr.result as string)
    fr.onerror = () => reject(new Error("readAsDataURL failed"))
    fr.readAsDataURL(blob)
  })
}

/**
 * The source Develop itself renders a photo from, when that is a PV2 RAW's linear image. A preview must start from the
 * same pixels (ADR-0030): the 8-bit demosaic has the default camera profile and the tone maths already baked in, so a
 * different profile or a tone slider would show nothing on it.
 * @param image - The photo.
 * @returns The photo's edit source with a linear image, or null for any other photo.
 */
async function linearSourceFor(image: ImageRecord) {
  if (!image.isRaw || image.enhanced || image.unsupported) return null
  const source = await loadEditSource(image).catch(() => null)
  return source?.linear ? source : null
}

/**
 * Renders `image` with the given settings + masks to a small preview and returns a JPEG data URL, through the same
 * render body and from the same source as Develop and the Library thumbnails (ADR-0030): profile and Amount, tone,
 * retouch, LUT, masks and crop all apply. Null when there is no source or no GPU renderer, or when `signal` was aborted
 * before this preview's turn (a newer hover or edit made it pointless — nothing is rendered then).
 * @param image - The photo.
 * @param settings - The settings to preview.
 * @param masks - The masks to apply.
 * @param maxDim - Longest side of the preview.
 * @param signal - Aborted when the preview is no longer wanted.
 * @returns The JPEG data URL, or null.
 */
export async function renderSettingsPreview(
  image: ImageRecord,
  settings: EditSettings,
  masks: Mask[],
  maxDim = 160,
  signal?: AbortSignal
): Promise<string | null> {
  return queue(async () => {
    if (signal?.aborted) return null
    const linear = await linearSourceFor(image)
    const release = linear && holdBitmap(linear.bitmap) // Develop's own cache may drop it during the render
    try {
      const source = linear?.bitmap ?? (await sourceFor(image, maxDim <= SMALL_SOURCE))
      if (!source) return null
      if (signal?.aborted) return null
      const r = await ensureRenderer()
      const canvas = lease.canvas
      if (!r || !r.isAvailable || !canvas) return null
      // The photo's own camera look (ADR-0032), whatever the settings carry: a snapshot or step saved before its match.
      const editSettings = keepPhotoMatch(structuredClone(settings), image.editSettings)
      const synthetic: ImageRecord = { ...image, editSettings, masks }
      await renderRecordToCanvas(r, canvas, source, synthetic, { applyCrop: true, maxDim, linear: linear?.linear })
      const bmp = await r.snapshot()
      if (!bmp) return null
      const out = new OffscreenCanvas(bmp.width, bmp.height)
      out.getContext("2d")!.drawImage(bmp, 0, 0)
      bmp.close()
      return toDataUrl(await out.convertToBlob({ type: "image/jpeg", quality: 0.8 }))
    } finally {
      release?.()
    }
  })
}

/** Frees the preview renderer + cached bitmaps once the running preview ended (call on project close). */
export function disposePreviewRenderer(): void {
  void queue(() => {
    lease.dispose()
    for (const b of sourceCache.values()) b.close()
    sourceCache.clear()
  })
}
