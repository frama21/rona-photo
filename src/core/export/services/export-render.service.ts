/**
 * The store-free export compute core. This is the ONLY part of export that
 * renders and encodes, and it imports nothing from the store, storage or the
 * filesystem — so it runs unchanged either on the main thread or inside
 * `export-worker.ts`. All I/O (loading the source, LUT, masks, watermark) is
 * resolved by the orchestrator and marshaled in as plain data.
 *
 * A single LumenRenderer + OffscreenCanvas is held per module instance so the
 * WebGL2 context and the six shader programs compile once for a whole batch,
 * not once per photo.
 */

import { clamp, deepClone } from "@/core/helpers"
import type { Mask } from "@/shared/entities/masks"
import { convertFloatRGBAInPlace, convert8BitRGBAInPlace } from "../helpers/color-convert.helper"
import type { GpuPreference, Renderer } from "@/core/render/types/renderer.types"
import { targetDimensions } from "../helpers/export-dimensions.helper"
import { encodeCanvas, encodeHighBitDepth, embedMetadata } from "../helpers/export-encode.helper"
import type { ComposeExportInput } from "../types/export.types"
import { blendWatermarkIntoFloat, drawWatermark } from "../helpers/export-watermark.helper"
import { createRendererLease } from "@/core/render/helpers/renderer-lease.helper"
import { applyRetouch } from "@/core/render/helpers/retouch.helper"
import { applyRetouchLinear } from "@/core/render/helpers/retouch-linear.helper"
import { applyAdjustmentsCPU } from "@/core/render/helpers/cpu-renderer.helper"
import { croppedDimensions } from "@/core/render/helpers/crop-math.helper"
import { OUTPUT_SHARPEN } from "@/core/export/constants/export-render.constant"

// -- Batch-amortized renderer -------------------------------------------------
// The preference is read when the renderer is first created, so keep the latest one the caller passed.
let currentPreference: GpuPreference = "auto"
const lease = createRendererLease({
  width: 1,
  height: 1,
  preference: () => currentPreference,
  resizeOnAcquire: true
})

/**
 * The shared export renderer, sized for this photo.
 * @param width - Output width.
 * @param height - Output height.
 * @param pref - The GPU backend preference.
 * @returns The renderer, or null.
 */
function ensureRenderer(width: number, height: number, pref: GpuPreference): Promise<Renderer | null> {
  currentPreference = pref
  return lease.acquire(width, height)
}

/** Frees the batch renderer (call after a batch, or on worker teardown). */
export type { ComposeExportInput }

/** Releases the shared export renderer. */
export function disposeComposeRenderer(): void {
  lease.dispose()
}

/**
 * Drops any AI-mask textures a compose registered, so they never bleed.
 * @param masks - The masks of the photo just exported.
 */
function clearMaskTextures(masks: Mask[]): void {
  const renderer = lease.peek()
  if (!renderer) return
  for (const mask of masks) {
    if (mask.kind.startsWith("ai-") && renderer.hasMaskBitmap(mask.id)) {
      renderer.setMaskBitmap(mask.id, null)
    }
  }
}

/**
 * Renders + encodes one photo to its final export Blob. Pure compute: no store,
 * no storage, no network. Safe on the main thread or in a worker.
 * @param input - The source, settings, masks and export options.
 * @returns The finished file.
 */
export async function composeExport(input: ComposeExportInput): Promise<Blob> {
  const { source, editSettings, masks, settings } = input

  const retouched = applyRetouch(source, editSettings.retouch)
  const crop = croppedDimensions(source.width, source.height, editSettings, true)
  const target = targetDimensions(crop.width, crop.height, settings)

  const exportSettings = deepClone(editSettings)
  exportSettings.sharpening.amount = clamp(
    exportSettings.sharpening.amount + OUTPUT_SHARPEN[settings.sharpenFor],
    0,
    150
  )

  const composited = new OffscreenCanvas(target.width, target.height)
  const r = await ensureRenderer(target.width, target.height, input.gpuBackend)

  if (r && r.isAvailable) {
    r.setImage(input.linear ? applyRetouchLinear(input.linear, editSettings.retouch) : retouched)
    // The GPU holds its own copy now: drop the decoded source before the full-size targets are allocated.
    if (retouched !== source) {
      // A retouched copy is a canvas: shrinking it frees its backing store.
      if ("close" in retouched) retouched.close()
      else retouched.width = retouched.height = 0
    }
    source.close()
    r.setLUT(input.lut)
    for (const { id, bitmap } of input.aiMaskBitmaps) {
      r.setMaskBitmap(id, bitmap)
      bitmap.close()
    }
    r.render(exportSettings, masks, { applyCrop: true, grainSeed: input.grainSeed })
    const ctx = composited.getContext("2d", { alpha: settings.format === "png" })!
    // Snapshot via the renderer (a WebGPU canvas can't be drawImage'd directly).
    const rendered = await r.snapshot()
    if (rendered) {
      ctx.drawImage(rendered, 0, 0)
      rendered.close()
    }
    clearMaskTextures(masks)
  } else {
    // CPU fallback: crop + core adjustments only (TDD §14.1).
    const ctx = composited.getContext("2d", { alpha: settings.format === "png" })!
    const rect = editSettings.crop.enabled ? editSettings.crop.rect : { x: 0, y: 0, width: 1, height: 1 }
    ctx.drawImage(
      retouched,
      rect.x * source.width,
      rect.y * source.height,
      rect.width * source.width,
      rect.height * source.height,
      0,
      0,
      target.width,
      target.height
    )
    const imageData = ctx.getImageData(0, 0, target.width, target.height)
    applyAdjustmentsCPU(imageData, editSettings)
    ctx.putImageData(imageData, 0, 0)
  }

  // TIFF carries metadata as baseline IFD tags injected at encode time; JPEG and
  // PNG get an Exif block spliced in afterwards (embedMetadata).
  let tiffTags: Record<string, Array<string | number>> = {}
  if (settings.format === "tiff" && input.exifSource) {
    const { baselineTiffTags } = await import("@/core/codecs/exif/helpers/exif-writer.helper")
    tiffTags = baselineTiffTags({ ...input.exifSource, width: target.width, height: target.height })
  }

  // 16-bit PNG/TIFF: read the float render target directly (before teardown)
  // and hand-encode. The watermark, if any, is blended into the float buffer at
  // its own precision. Falls through to the 8-bit path if the float readback or
  // CompressionStream is unavailable.
  if (settings.bitDepth === 16 && settings.format !== "jpeg" && r && r.isAvailable) {
    const float = await r.readFloatRGBA()
    if (float && float.width === target.width && float.height === target.height) {
      try {
        // Blend the (sRGB) watermark FIRST, then convert photo + watermark
        // together — matching the 8-bit path, so a coloured logo watermark is
        // converted too (not left as raw sRGB in a wide-gamut buffer). TIFF
        // stays sRGB (no ICC path), so it is never converted here.
        await blendWatermarkIntoFloat(float, settings, input.watermarkBlob)
        if (settings.format === "png") convertFloatRGBAInPlace(float, settings.colorSpace)
        const high = await encodeHighBitDepth(float, settings, tiffTags)
        source.close()
        for (const { bitmap } of input.aiMaskBitmaps) bitmap.close()
        return embedMetadata(high, input, target)
      } catch {
        // Fall through to the 8-bit path below.
      }
    }
  }

  const ctx = composited.getContext("2d")!
  await drawWatermark(ctx, target.width, target.height, settings, input.watermarkBlob)

  // Wide-gamut conversion for 8-bit JPEG/PNG (after the watermark, so its white
  // is written in target space; TIFF stays sRGB). The ICC tag is added in
  // embedMetadata to match these pixels.
  if (settings.colorSpace !== "srgb" && (settings.format === "jpeg" || settings.format === "png")) {
    const img = ctx.getImageData(0, 0, target.width, target.height)
    convert8BitRGBAInPlace(img.data, settings.colorSpace)
    ctx.putImageData(img, 0, 0)
  }

  source.close()
  for (const { bitmap } of input.aiMaskBitmaps) bitmap.close()

  const encoded = await encodeCanvas(composited, settings, tiffTags)
  return embedMetadata(encoded, input, target)
}
