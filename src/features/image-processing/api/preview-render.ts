/**
 * On-demand small previews of arbitrary edit settings for one image — used by
 * preset swatches (FR-PRE-001) and history-state thumbnails (FR-HIS-001). Uses
 * its OWN lazily-created offscreen renderer so it never contends with the live
 * pipeline or the thumbnail-regen renderer, and serializes renders on a queue
 * (the renderer + its canvas are shared across calls). Returns a JPEG data URL
 * for easy <img src=> use + string caching by the caller.
 */
import { createRenderer, type Renderer } from "../lib/engine/renderer"
import { renderRecordToCanvas } from "./render-image"
import { previewAssetName } from "./preview-loader"
import { storage } from "@shared/api/storage"
import { useAppStore } from "@app/store"
import type { ImageRecord } from "@entities/image"
import type { EditSettings } from "@entities/adjustment"
import type { Mask } from "@entities/mask"

const CAPTURE = 256
let renderer: Renderer | null = null
let rendererPromise: Promise<Renderer | null> | null = null
let canvas: OffscreenCanvas | null = null
/** Small LRU of decoded preview bitmaps keyed by image id. */
const sourceCache = new Map<string, ImageBitmap>()
let queue: Promise<unknown> = Promise.resolve()

async function ensureRenderer(): Promise<Renderer | null> {
  if (typeof OffscreenCanvas === "undefined") return null
  if (renderer) return renderer
  if (!rendererPromise) {
    canvas = new OffscreenCanvas(CAPTURE, CAPTURE)
    const pref = useAppStore.getState().ui.gpuBackend
    rendererPromise = createRenderer(canvas, pref).then(r => (renderer = r))
  }
  return rendererPromise
}

async function sourceFor(image: ImageRecord): Promise<ImageBitmap | null> {
  const cached = sourceCache.get(image.id)
  if (cached) return cached
  const projectId = useAppStore.getState().catalog.projectId
  if (!projectId) return null
  const blob = await storage.readAsset(projectId, "previews", previewAssetName(image), "preview")
  if (!blob) return null
  try {
    const bmp = await createImageBitmap(blob)
    sourceCache.set(image.id, bmp)
    if (sourceCache.size > 4) {
      const oldest = sourceCache.keys().next().value as string
      sourceCache.get(oldest)?.close()
      sourceCache.delete(oldest)
    }
    return bmp
  } catch {
    return null
  }
}

async function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader()
    fr.onload = () => resolve(fr.result as string)
    fr.onerror = () => reject(new Error("readAsDataURL failed"))
    fr.readAsDataURL(blob)
  })
}

/**
 * Renders `image` with the given settings + masks to a small preview and returns
 * a JPEG data URL. Null when there is no source preview or no GPU renderer.
 */
export async function renderSettingsPreview(
  image: ImageRecord,
  settings: EditSettings,
  masks: Mask[],
  maxDim = 160
): Promise<string | null> {
  const run = queue.then(async () => {
    const source = await sourceFor(image)
    if (!source) return null
    const r = await ensureRenderer()
    if (!r || !r.isAvailable || !canvas) return null
    const synthetic: ImageRecord = { ...image, editSettings: settings, masks }
    await renderRecordToCanvas(r, canvas, source, synthetic, { applyCrop: true, maxDim })
    const bmp = await r.snapshot()
    if (!bmp) return null
    const out = new OffscreenCanvas(bmp.width, bmp.height)
    out.getContext("2d")!.drawImage(bmp, 0, 0)
    bmp.close()
    return toDataUrl(await out.convertToBlob({ type: "image/jpeg", quality: 0.8 }))
  })
  queue = run.catch(() => null)
  return run
}

/** Frees the preview renderer + cached bitmaps (call on project close). */
export function disposePreviewRenderer(): void {
  renderer?.dispose()
  renderer = null
  rendererPromise = null
  canvas = null
  for (const b of sourceCache.values()) b.close()
  sourceCache.clear()
}
