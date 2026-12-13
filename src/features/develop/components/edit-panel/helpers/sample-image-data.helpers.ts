import { useAppStore } from "@/app/stores"
import { loadEditBitmap } from "@/shared/services/catalog"
import { samplePixels } from "@/core/render/helpers/histogram.helpers"
import { useEditorStore } from "../../../stores/editor.store"

/**
 * Loads the active image's edit bitmap, draws it into a canvas, and returns
 * downsampled ImageData suitable for auto-enhance / auto-WB estimation.
 * @returns The sampled pixels, or null when no photo is open or it can't be loaded.
 */
export async function sampleActiveImageData(): Promise<ImageData | null> {
  const s = useAppStore.getState()
  const id = useEditorStore.getState().editingImageId ?? s.catalog.activeImageId
  if (!id) return null
  const image = s.catalog.images.find(img => img.id === id)
  if (!image) return null

  const bitmap = await loadEditBitmap(image)
  if (!bitmap) return null

  const canvas = document.createElement("canvas")
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const ctx = canvas.getContext("2d")
  if (!ctx) return null
  ctx.drawImage(bitmap, 0, 0)
  return samplePixels(canvas, 256)
}
