import type { CropAspect } from "@engine/domain/edit-settings"
import { aspectValue, centeredCropRect } from "@features/image-processing"
import { useAppStore } from "@shared/store"

/**
 * Applies an aspect preset: stores it, re-centers the rect on the new ratio and
 * commits. Shared by the crop panel and the viewer's floating toolbar so both
 * behave identically.
 */
export function applyCropAspect(aspect: CropAspect, imageAspect: number, customRatio?: [number, number]): void {
  const { editor } = useAppStore.getState()
  const ratio = customRatio ?? editor.editSettings.crop.customRatio
  editor.setAdjustment("crop.aspectRatio", aspect)
  if (customRatio) editor.setAdjustment("crop.customRatio", customRatio)
  const target = aspectValue(aspect, ratio, imageAspect)
  if (target !== null) {
    editor.setAdjustment("crop.rect", centeredCropRect(target, imageAspect))
  }
  editor.setAdjustment("crop.enabled", true)
  editor.commitHistory(`Crop Aspect ${aspect}`)
}

/** Commits the current crop and leaves the tool. */
export function commitCrop(): void {
  const { editor } = useAppStore.getState()
  editor.setAdjustment("crop.enabled", true)
  editor.commitHistory("Crop")
  editor.setActiveTool("none")
}
