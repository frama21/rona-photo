import { useEditorStore } from "@/features/develop/stores/editor.store"
import type { ImageRecord } from "@/shared/entities/image-record"
import type { LinearImage } from "@/core/color/types"
import type { PhotoLook } from "@/shared/entities/edit-settings"
import { useAppStore } from "@/app/stores"
import { shouldMatch, loadImportPreview, fitPhotoLook } from "@/shared/services/catalog"
import type { EditorState } from "@/features/develop/types"
import type { AppStore } from "@/app/stores"
import { isMaskingPanelOpen } from "@/features/develop/helpers/masking-panel.helpers"
import { useDevelopUiStore } from "@/features/develop/stores/develop-ui.store"
import { grainSeedFor } from "@/shared/services/catalog"

/** Tells the render effect a new frame is due (renderer ready, mask bitmap uploaded, source loaded). */
export function bumpRenderVersion(): void {
  useEditorStore.setState(s => ({ renderVersion: s.renderVersion + 1 }))
}

/**
 * Editor fields that change what a frame looks like; a change in any of them schedules a render.
 * @param e - The editor state.
 * @returns The values to compare.
 */
export function renderInputs(e: EditorState): unknown[] {
  return [
    e.renderVersion,
    e.beforeAfter,
    e.activeTool,
    e.showMaskOverlay,
    e.activeMaskId,
    e.suppressMaskOverlay,
    e.interactions > 0
  ]
}

/**
 * Everything one frame needs from the store: settings, masks, crop and overlay state.
 * @param s - The store state.
 * @param image - The photo.
 * @returns The frame description.
 */
export function frameFor(s: AppStore, image: ImageRecord) {
  const {
    editSettings,
    masks,
    activeTool,
    beforeAfter,
    showMaskOverlay,
    activeMaskId,
    suppressMaskOverlay,
    interactions
  } = useEditorStore.getState()
  return {
    settings: editSettings,
    masks,
    // Guided Upright draws over the uncropped frame (like the crop tool), so its normalized guide coordinates map
    // straight to source coordinates.
    applyCrop: activeTool !== "crop" && activeTool !== "guided-upright",
    showOriginal: beforeAfter,
    // Overlay follows the selected mask, whatever its kind — AI masks have no tool, so gating on the tool used to
    // hide them entirely. Three gates: the "Show overlay" switch, the Masking panel being open (auto, like the Crop
    // grid), and not mid-drag on a slider (so the live effect is visible while tuning).
    maskOverlayId:
      showMaskOverlay &&
      isMaskingPanelOpen(s.ui.openPanels, useDevelopUiStore.getState().mobileBottomSheet) &&
      !suppressMaskOverlay
        ? activeMaskId
        : null,
    grainSeed: grainSeedFor(image),
    // A drag is running: render at reduced size, the full frame follows when it ends.
    draft: interactions > 0
  }
}

/**
 * Fits a RAW's default profile to its camera preview, once per photo (ADR-0032), so the real decode keeps the colour
 * the user has been looking at. Skipped when it was tried (the warm-up may have done it), when the photo has a profile
 * of its own choosing, or when the preview does not fit the photo.
 * @param image - The photo.
 * @param linear - Its decoded linear image.
 * @param preview - The camera preview when the caller has it open already; else it is read from the project.
 * @returns The look; null when it was tried and found nothing; undefined when it was skipped.
 */
export async function matchFor(
  image: ImageRecord,
  linear: LinearImage,
  preview?: ImageBitmap | null
): Promise<PhotoLook | null | undefined> {
  // The record the editor writes back to on every change, so the live profile choice is read.
  const current = useAppStore.getState().catalog.images.find(i => i.id === image.id) ?? image
  if (!shouldMatch(current)) return undefined
  const own = preview ? null : await loadImportPreview(current)
  try {
    return await fitPhotoLook(current, linear, preview ?? own)
  } finally {
    own?.close()
  }
}
