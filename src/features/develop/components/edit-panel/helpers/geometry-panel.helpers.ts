import type { ParamMeta } from "@/shared/entities/edit-settings/index"
import { useAppStore } from "@/app/stores/index"
import { useEditorStore } from "@/features/develop/stores/editor.store"
import { loadEditBitmap } from "@/shared/services/catalog/index"
import { samplePixels } from "@/core/render/helpers/histogram.helpers"

/**
 * Slider metadata.
 * @param label - The label.
 * @param min - Minimum.
 * @param max - Maximum.
 * @param defaultValue - Default value.
 * @param step - Step.
 * @param decimals - Decimals shown.
 * @returns The metadata.
 */
export function meta(
  label: string,
  min: number,
  max: number,
  defaultValue = 0,
  step = 1,
  decimals = 0
): ParamMeta {
  return { label, min, max, step, decimals, defaultValue }
}

/**
 * Loads the active image and returns downsampled pixels for horizon analysis.
 * @returns The pixels, or null.
 */
export async function sampleForUpright(): Promise<ImageData | null> {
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
  return samplePixels(canvas, 512)
}
