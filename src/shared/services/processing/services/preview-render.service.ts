/** The app's settings previews: core's `SettingsPreviewRenderer` (core/render) over the store and edit sources. */
import { useAppStore } from "@/app/stores"
import type { ImageRecord } from "@/core/entities/image-record"
import type { EditSettings } from "@/core/entities/edit-settings"
import type { Mask } from "@/core/entities/masks"
import { SettingsPreviewRenderer } from "@/core/render/services"
import { loadEditSource } from "./preview-loader.service"

const previews = new SettingsPreviewRenderer({
  gpuPreference: () => useAppStore.getState().ui.gpuBackend,
  projectId: () => useAppStore.getState().catalog.projectId,
  loadSource: image => loadEditSource(image)
})

/**
 * Renders a small JPEG preview of the given settings and masks (`SettingsPreviewRenderer.render`).
 * @param image - The photo.
 * @param settings - The settings to preview.
 * @param masks - The masks to apply.
 * @param maxDim - Longest side of the preview.
 * @param signal - Aborted when the preview is no longer wanted.
 * @returns The JPEG data URL, or null.
 */
export function renderSettingsPreview(
  image: ImageRecord,
  settings: EditSettings,
  masks: Mask[],
  maxDim?: number,
  signal?: AbortSignal
): Promise<string | null> {
  return previews.render(image, settings, masks, maxDim, signal)
}

/** Frees the preview renderer + cached bitmaps once the running preview ended (call on project close). */
export function disposePreviewRenderer(): void {
  previews.dispose()
}
