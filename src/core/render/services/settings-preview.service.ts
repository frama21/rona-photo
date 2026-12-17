/**
 * On-demand small previews of arbitrary edit settings for one image — used by
 * preset swatches (FR-PRE-001) and history-state thumbnails (FR-HIS-001). Uses
 * its OWN lazily-created offscreen renderer so it never contends with the live
 * pipeline or the thumbnail-regen renderer, and serializes renders on a queue
 * (the renderer + its canvas are shared across calls). Returns a JPEG data URL
 * for easy <img src=> use + string caching by the caller.
 */

import { serialQueue } from "@/core/helpers"
import { storage } from "@/core/storage/services"
import type { ImageRecord } from "@/core/entities/image-record"
import { keepPhotoMatch, type EditSettings } from "@/core/entities/edit-settings"
import type { Mask } from "@/core/entities/masks"
import { previewAssetName } from "../helpers"
import { holdBitmap } from "./bitmap-hold.service"
import { renderRecordToCanvas } from "./record-render.service"
import { createRendererLease } from "./renderer-lease.service"
import type { Renderer, RendererLease, SettingsPreviewDeps } from "@/core/render/types"
import { CAPTURE, SMALL_SOURCE } from "@/core/render/constants"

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

/** Renders settings previews, one at a time, on its own offscreen renderer. */
export class SettingsPreviewRenderer {
  private readonly lease: RendererLease
  /** Small LRU of decoded preview bitmaps keyed by image id. */
  private readonly sourceCache = new Map<string, ImageBitmap>()
  private readonly queue = serialQueue()

  constructor(private readonly deps: SettingsPreviewDeps) {
    this.lease = createRendererLease({ width: CAPTURE, height: CAPTURE, preference: () => deps.gpuPreference() })
  }

  /**
   * The (cached) source bitmap for a preview render.
   * @param image - The photo.
   * @param small - Use a downscaled source.
   * @returns The bitmap, or null.
   */
  private async sourceFor(image: ImageRecord, small: boolean): Promise<ImageBitmap | null> {
    const key = small ? `${image.id}:small` : image.id
    const cached = this.sourceCache.get(key)
    if (cached) return cached
    let bmp: ImageBitmap
    if (small) {
      // Tiny outputs don't need the full preview re-uploaded to the GPU on every call: scale it down once.
      const full = await this.sourceFor(image, false)
      if (!full) return null
      const scale = Math.min(1, SMALL_SOURCE / Math.max(full.width, full.height))
      bmp = await createImageBitmap(full, {
        resizeWidth: Math.max(1, Math.round(full.width * scale)),
        resizeHeight: Math.max(1, Math.round(full.height * scale)),
        resizeQuality: "medium"
      })
    } else {
      const projectId = this.deps.projectId()
      if (!projectId) return null
      const blob = await storage.readAsset(projectId, "previews", previewAssetName(image), "preview")
      if (!blob) return null
      try {
        bmp = await createImageBitmap(blob)
      } catch {
        return null
      }
    }
    this.sourceCache.set(key, bmp)
    if (this.sourceCache.size > 8) {
      const oldest = this.sourceCache.keys().next().value as string
      this.sourceCache.get(oldest)?.close()
      this.sourceCache.delete(oldest)
    }
    return bmp
  }

  /**
   * The source Develop itself renders a photo from, when that is a PV2 RAW's linear image. A preview must start from
   * the same pixels (ADR-0030): the 8-bit demosaic has the default camera profile and the tone maths already baked in,
   * so a different profile or a tone slider would show nothing on it.
   * @param image - The photo.
   * @returns The photo's edit source with a linear image, or null for any other photo.
   */
  private async linearSourceFor(image: ImageRecord) {
    if (!image.isRaw || image.enhanced || image.unsupported) return null
    const source = await this.deps.loadSource(image).catch(() => null)
    return source?.linear ? source : null
  }

  /**
   * Renders `image` with the given settings + masks to a small preview and returns a JPEG data URL, through the same
   * render body and from the same source as Develop and the Library thumbnails (ADR-0030): profile and Amount, tone,
   * retouch, LUT, masks and crop all apply. Without a GPU it draws the basic adjustments only. Null when there is no source, or when `signal` was
   * aborted before this preview's turn (a newer hover or edit made it pointless — nothing is rendered then).
   * @param image - The photo.
   * @param settings - The settings to preview.
   * @param masks - The masks to apply.
   * @param maxDim - Longest side of the preview.
   * @param signal - Aborted when the preview is no longer wanted.
   * @returns The JPEG data URL, or null.
   */
  async render(
    image: ImageRecord,
    settings: EditSettings,
    masks: Mask[],
    maxDim = 160,
    signal?: AbortSignal
  ): Promise<string | null> {
    return this.queue(async () => {
      if (signal?.aborted) return null
      const projectId = this.deps.projectId()
      const linear = await this.linearSourceFor(image)
      const release = linear && holdBitmap(linear.bitmap) // Develop's own cache may drop it during the render
      try {
        const source = linear?.bitmap ?? (await this.sourceFor(image, maxDim <= SMALL_SOURCE))
        if (!source) return null
        if (signal?.aborted) return null
        const r = await this.lease.acquire()
        // No GPU: the same CPU fallback as Develop (TDD §14.1), on a canvas of its own.
        const gpu = r?.isAvailable && this.lease.canvas ? r : null
        const canvas = gpu ? this.lease.canvas! : new OffscreenCanvas(1, 1)
        // The photo's own camera look (ADR-0032), whatever the settings carry: a snapshot or step saved before its match.
        const editSettings = keepPhotoMatch(structuredClone(settings), image.editSettings)
        const synthetic: ImageRecord = { ...image, editSettings, masks }
        await renderRecordToCanvas(gpu ?? ({ isAvailable: false } as Renderer), canvas, source, synthetic, {
          applyCrop: true,
          maxDim,
          linear: linear?.linear,
          projectId
        })
        let out = canvas
        if (gpu) {
          const bmp = await gpu.snapshot()
          if (!bmp) return null
          out = new OffscreenCanvas(bmp.width, bmp.height)
          out.getContext("2d")!.drawImage(bmp, 0, 0)
          bmp.close()
        }
        return toDataUrl(await out.convertToBlob({ type: "image/jpeg", quality: 0.8 }))
      } finally {
        release?.()
      }
    })
  }

  /** Frees the renderer and cached bitmaps once the running preview ended (call on project close). */
  dispose(): void {
    void this.queue(() => {
      this.lease.dispose()
      for (const b of this.sourceCache.values()) b.close()
      this.sourceCache.clear()
    })
  }
}
