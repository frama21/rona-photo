import { getLutForSettings, loadMaskBitmap } from "@/shared/services/catalog"
import type { ImageRecord } from "@/shared/entities/image-record"
import type { EditSettings } from "@/shared/entities/edit-settings"
import type { Mask } from "@/shared/entities/masks"
import type { ZoomSetup } from "@/core/export/types/zoom-tiles.types"
import type { SourceFormat } from "@/core/export/types/export-job.types"

/**
 * How the worker decodes the photo's original.
 * @param image - The photo.
 * @returns The source format.
 */
export function zoomSourceFormat(image: ImageRecord): SourceFormat {
  if (image.enhanced) return "enhanced-dng"
  return image.isRaw ? "raw" : "image"
}

/**
 * A key that changes when the LUT or an AI mask's bitmap does, so the worker's renderer is set up again only then.
 * @param settings - The develop settings.
 * @param masks - The masks.
 * @returns The key.
 */
export function zoomSetupKey(settings: EditSettings, masks: Mask[]): string {
  const ai = masks.flatMap(m => (m.kind.startsWith("ai-") && "bitmapRef" in m && m.bitmapRef ? [m.bitmapRef] : []))
  return `${settings.lut.enabled ? settings.lut.fileName : ""}|${ai.join(",")}`
}

/**
 * Loads the LUT and the AI-mask bitmaps a tile renderer needs (fresh bitmaps, handed over to the worker).
 * @param settings - The develop settings.
 * @param masks - The masks.
 * @returns The setup and the bitmaps to transfer.
 */
export async function loadZoomSetup(
  settings: EditSettings,
  masks: Mask[]
): Promise<{ setup: ZoomSetup; transfer: Transferable[] }> {
  const aiMaskBitmaps: ZoomSetup["aiMaskBitmaps"] = []
  for (const mask of masks) {
    if (!mask.kind.startsWith("ai-") || !("bitmapRef" in mask) || !mask.bitmapRef) continue
    const bitmap = await loadMaskBitmap(mask.bitmapRef)
    if (bitmap) aiMaskBitmaps.push({ id: mask.id, bitmap })
  }
  return {
    setup: { lut: await getLutForSettings(settings), aiMaskBitmaps },
    transfer: aiMaskBitmaps.map(m => m.bitmap)
  }
}
