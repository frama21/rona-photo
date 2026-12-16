/** Core's one render body (core/render), with the LUT and AI mask files of the open project. */
import { useAppStore } from "@/app/stores"
import type { ImageRecord } from "@/core/entities/image-record"
import { renderRecordToCanvas as renderRecord } from "@/core/render/services"
import type { AnyCanvas, Renderer, RenderRecordOptions } from "@/core/render/types"

export { grainSeedFor } from "@/core/render/helpers"

/**
 * Renders `image`'s edited pixels onto `canvas` (core's `renderRecordToCanvas`).
 * @param renderer - The GPU renderer.
 * @param canvas - The canvas to draw into (resized).
 * @param bitmap - The source pixels; null when a PV2 RAW is rendered from `opts.linear` alone.
 * @param image - The photo record.
 * @param opts - Crop and maximum size options.
 * @returns When drawn.
 */
export function renderRecordToCanvas(
  renderer: Renderer,
  canvas: AnyCanvas,
  bitmap: ImageBitmap | AnyCanvas | null,
  image: ImageRecord,
  opts: RenderRecordOptions = {}
): Promise<void> {
  const projectId = useAppStore.getState().catalog.projectId
  return renderRecord(renderer, canvas, bitmap, image, { projectId, ...opts })
}
