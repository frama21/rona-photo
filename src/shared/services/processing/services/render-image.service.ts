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

import { loadMaskBitmap } from "./mask-bitmap.service"
import type { ImageRecord } from "@/shared/entities/image-record"
import type { EditSettings } from "@/shared/entities/edit-settings"
import type { Mask } from "@/shared/entities/masks"
import type { Renderer } from "@/core/render/types/renderer.types"
import { applyRetouch } from "@/core/render/helpers/retouch.helpers"
import { applyRetouchLinear } from "@/core/render/helpers/retouch-linear.helpers"
import { applyAdjustmentsCPU } from "@/core/render/helpers/cpu-renderer.helpers"
import { croppedDimensions } from "@/core/render/helpers/crop-math.helpers"
import { detailScaleFor } from "@/core/render/helpers/detail-scale.helpers"
import { getLutForSettings } from "./lut-store.service"
import type { AnyCanvas, RenderRecordOptions } from "@/shared/services/processing/types/render-image.types"

/**
 * Grain is procedural and seeded per image; Develop and export must use the
 * SAME seed or a grainy photo shows a different pattern once exported. This is
 * that single seed.
 * @param image - The photo.
 * @returns The grain seed.
 */
export function grainSeedFor(image: Pick<ImageRecord, "id">): number {
  return (image.id.codePointAt(0) ?? Number.NaN) + (image.id.codePointAt(3) ?? Number.NaN)
}

/**
 * Output size for a record's render, honoring crop and an optional cap.
 * @param bitmap - The source size.
 * @param settings - The develop settings.
 * @param opts - Crop and maximum size options.
 * @returns The output width and height.
 */
function renderOutputSize(
  bitmap: { width: number; height: number },
  settings: EditSettings,
  opts: RenderRecordOptions
): { width: number; height: number } {
  const applyCrop = opts.applyCrop ?? true
  const dims = croppedDimensions(bitmap.width, bitmap.height, settings, applyCrop)
  const cap = opts.maxDim
  if (!cap || (dims.width <= cap && dims.height <= cap)) return dims
  const scale = cap / Math.max(dims.width, dims.height)
  return {
    width: Math.max(1, Math.round(dims.width * scale)),
    height: Math.max(1, Math.round(dims.height * scale))
  }
}

/**
 * The settings with the output-sharpening boost added (capped at 150), or the settings unchanged without one.
 * @param settings - The develop settings.
 * @param boost - Extra sharpening amount.
 * @returns The settings to render.
 */
function boostedSettings(settings: EditSettings, boost: number | undefined): EditSettings {
  if (!boost) return settings
  return {
    ...settings,
    sharpening: { ...settings.sharpening, amount: Math.min(150, settings.sharpening.amount + boost) }
  }
}

/**
 * Hands the renderer any AI mask bitmaps it does not hold yet.
 * @param renderer - The GPU renderer.
 * @param masks - The photo's masks.
 */
async function loadAiMaskBitmaps(renderer: Renderer, masks: Mask[]): Promise<void> {
  for (const mask of masks) {
    if (mask.kind.startsWith("ai-") && "bitmapRef" in mask && mask.bitmapRef && !renderer.hasMaskBitmap(mask.id)) {
      const bmp = await loadMaskBitmap(mask.bitmapRef)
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
 * @param opts - Crop and maximum size options.
 */
export async function renderRecordToCanvas(
  renderer: Renderer,
  canvas: AnyCanvas,
  bitmap: ImageBitmap | AnyCanvas | null,
  image: ImageRecord,
  opts: RenderRecordOptions = {}
): Promise<void> {
  const applyCrop = opts.applyCrop ?? true
  const settings = boostedSettings(image.editSettings, opts.sharpenBoost)
  const masks: Mask[] = image.masks
  const size = bitmap ?? opts.linear
  if (!size) return

  const dims = renderOutputSize(size, settings, opts)
  if (canvas.width !== dims.width) canvas.width = dims.width
  if (canvas.height !== dims.height) canvas.height = dims.height

  if (renderer.isAvailable) {
    await loadAiMaskBitmaps(renderer, masks)
    renderer.setImage(
      opts.linear ? applyRetouchLinear(opts.linear, settings.retouch) : applyRetouch(bitmap!, settings.retouch)
    )
    renderer.setLUT(await getLutForSettings(settings))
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
