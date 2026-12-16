/**
 * The single GPU render body shared by the Develop viewer and the thumbnail
 * regenerator, so a grid/filmstrip/compare thumbnail cannot drift from the
 * loupe. One function, one set of pixels — divergence becomes a compile-time
 * impossibility rather than a bug to re-fix in each consumer.
 *
 * Export keeps its own body (it adds output sharpening and resizes to a target)
 * but shares `grainSeedFor`, so the one remaining source of divergence — the
 * grain seed, which differed between Develop and export — is closed too.
 */

import type { ImageRecord } from "@/core/entities/image-record"
import type { Mask } from "@/core/entities/masks"
import {
  applyAdjustmentsCPU,
  applyRetouch,
  applyRetouchLinear,
  boostedSettings,
  detailScaleFor,
  grainSeedFor,
  renderOutputSize
} from "../helpers"
import { readLutForSettings } from "./lut-store.service"
import { readMaskBitmap } from "./mask-bitmap.service"
import type { AnyCanvas, Renderer, RenderRecordOptions } from "@/core/render/types"

/**
 * Hands the renderer any AI mask bitmaps it does not hold yet.
 * @param renderer - The GPU renderer.
 * @param masks - The photo's masks.
 * @param projectId - The project the mask files belong to.
 */
async function loadAiMaskBitmaps(renderer: Renderer, masks: Mask[], projectId: string | null): Promise<void> {
  for (const mask of masks) {
    if (mask.kind.startsWith("ai-") && "bitmapRef" in mask && mask.bitmapRef && !renderer.hasMaskBitmap(mask.id)) {
      const bmp = await readMaskBitmap(mask.bitmapRef, projectId)
      if (bmp) renderer.setMaskBitmap(mask.id, bmp)
    }
  }
}

/**
 * Renders `image`'s edited pixels onto `canvas` using `renderer`, sizing the
 * canvas itself. Async because a LUT and any AI mask bitmaps must be resolved
 * first. Falls back to the CPU path (core adjustments only) when WebGL2 is
 * unavailable, exactly as the viewer does.
 * @param renderer - The GPU renderer.
 * @param canvas - The canvas to draw into (resized).
 * @param bitmap - The source pixels; null when a PV2 RAW is rendered from `opts.linear` alone (GPU only).
 * @param image - The photo record.
 * @param opts - Crop, maximum size and project options.
 */
export async function renderRecordToCanvas(
  renderer: Renderer,
  canvas: AnyCanvas,
  bitmap: ImageBitmap | AnyCanvas | null,
  image: ImageRecord,
  opts: RenderRecordOptions = {}
): Promise<void> {
  const applyCrop = opts.applyCrop ?? true
  const projectId = opts.projectId ?? null
  const settings = boostedSettings(image.editSettings, opts.sharpenBoost)
  const masks: Mask[] = image.masks
  const size = bitmap ?? opts.linear
  if (!size) return

  const dims = renderOutputSize(size, settings, opts)
  if (canvas.width !== dims.width) canvas.width = dims.width
  if (canvas.height !== dims.height) canvas.height = dims.height

  if (renderer.isAvailable) {
    await loadAiMaskBitmaps(renderer, masks, projectId)
    renderer.setImage(
      opts.linear ? applyRetouchLinear(opts.linear, settings.retouch) : applyRetouch(bitmap!, settings.retouch)
    )
    renderer.setLUT(await readLutForSettings(settings, projectId))
    renderer.render(settings, masks, {
      applyCrop,
      showOriginal: opts.showOriginal ?? false,
      maskOverlayId: opts.maskOverlayId ?? null,
      grainSeed: grainSeedFor(image),
      // Same scale rule as Develop and export, from this render's size: a thumbnail looks like Develop, scaled down.
      detailScale: detailScaleFor(
        dims,
        size,
        settings,
        applyCrop,
        Math.max(image.dimensions.width, image.dimensions.height) || undefined
      )
    })
    return
  }

  // CPU fallback (TDD §14.1): crop + core adjustments, no masks/detail. It needs the 8-bit source.
  if (!bitmap) return
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null
  if (!ctx) return
  const rect = applyCrop && settings.crop.enabled ? settings.crop.rect : { x: 0, y: 0, width: 1, height: 1 }
  ctx.drawImage(
    bitmap as CanvasImageSource,
    rect.x * bitmap.width,
    rect.y * bitmap.height,
    rect.width * bitmap.width,
    rect.height * bitmap.height,
    0,
    0,
    dims.width,
    dims.height
  )
  if (!opts.showOriginal) {
    const imageData = ctx.getImageData(0, 0, dims.width, dims.height)
    applyAdjustmentsCPU(imageData, settings)
    ctx.putImageData(imageData, 0, 0)
  }
}
