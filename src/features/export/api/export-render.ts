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
import { clamp } from "@shared/lib/math"
import { deepClone } from "@shared/lib/clone"
import type { EditSettings } from "@entities/adjustment"
import type { Mask } from "@entities/mask"
import type { ExportSettings, WatermarkSettings } from "@entities/preset"
import { applyOutputResolution } from "@helpers/image-encoders/resolution"
import type { ExifWriteSource } from "@helpers/exif-parser/exif-writer"
import { convertFloatRGBAInPlace, convert8BitRGBAInPlace } from "./color-convert"
import { createRenderer, type Renderer } from "@features/image-processing/lib/engine/renderer"
import type { GpuBackend } from "@app/store"
import { applyRetouch } from "@features/image-processing/lib/engine/retouch"
import { applyAdjustmentsCPU } from "@features/image-processing/lib/engine/cpu-renderer"
import { croppedDimensions } from "@features/image-processing/lib/engine/crop-math"
import { orientSource } from "@features/image-processing/lib/engine/orient"
import type { ParsedLUT } from "@features/image-processing"

/**
 * Everything `composeExport` needs, all structured-cloneable or transferable.
 * The orchestrator transfers `source` and the `aiMaskBitmaps` (they are freshly
 * decoded per photo); `lut`, `watermarkBlob` and `originalForExif` are cloned,
 * NOT transferred — the LUT in particular is a shared cached object and
 * detaching it would corrupt every later photo in the batch.
 */
export interface ComposeExportInput {
  source: ImageBitmap
  editSettings: EditSettings
  masks: Mask[]
  aiMaskBitmaps: Array<{ id: string; bitmap: ImageBitmap }>
  lut: ParsedLUT | null
  watermarkBlob: Blob | null
  settings: ExportSettings
  grainSeed: number
  /** The JPEG original whose EXIF to splice back in — set only when applicable. */
  originalForExif: Blob | null
  /**
   * Parsed metadata to SYNTHESISE an Exif block from, when there is no original
   * JPEG to copy (RAW/PNG/TIFF sources, or PNG/TIFF outputs). Null in "none"
   * mode. `width`/`height` are filled in at compose time with the output size.
   */
  exifSource: ExifWriteSource | null
  /** GPU backend preference (resolved on the main thread; the worker has no store). */
  gpuBackend: GpuBackend
}

/** Output sharpening offsets (PRD FR-EXP-002 Sharpen For). */
const OUTPUT_SHARPEN: Record<ExportSettings["sharpenFor"], number> = {
  none: 0,
  screen: 25,
  matte: 40,
  glossy: 50
}

type AnyCanvas = OffscreenCanvas

// -- Batch-amortized renderer -------------------------------------------------
let renderer: Renderer | null = null
let rendererPromise: Promise<Renderer | null> | null = null
let renderCanvas: OffscreenCanvas | null = null

async function ensureRenderer(width: number, height: number, pref: GpuBackend): Promise<Renderer | null> {
  if (typeof OffscreenCanvas === "undefined") return null
  if (!renderCanvas) renderCanvas = new OffscreenCanvas(width, height)
  else {
    renderCanvas.width = width
    renderCanvas.height = height
  }
  if (renderer) return renderer
  if (!rendererPromise) rendererPromise = createRenderer(renderCanvas, pref).then(r => (renderer = r))
  return rendererPromise
}

/** Frees the batch renderer (call after a batch, or on worker teardown). */
export function disposeComposeRenderer(): void {
  renderer?.dispose()
  renderer = null
  rendererPromise = null
  renderCanvas = null
}

export function targetDimensions(
  cropW: number,
  cropH: number,
  settings: ExportSettings
): { width: number; height: number } {
  const aspect = cropW / cropH
  const v = Math.max(settings.resizeValue, 16)
  let width = cropW
  let height = cropH

  switch (settings.resizeMode) {
    case "original":
      break
    case "long-edge":
      if (aspect >= 1) {
        width = v
        height = Math.round(v / aspect)
      } else {
        height = v
        width = Math.round(v * aspect)
      }
      break
    case "short-edge":
      if (aspect >= 1) {
        height = v
        width = Math.round(v * aspect)
      } else {
        width = v
        height = Math.round(v / aspect)
      }
      break
    case "width":
      width = v
      height = Math.round(v / aspect)
      break
    case "height":
      height = v
      width = Math.round(v * aspect)
      break
    case "megapixels": {
      const targetPx = (v / 100) * 1_000_000
      const scale = Math.sqrt(targetPx / (cropW * cropH))
      width = Math.round(cropW * scale)
      height = Math.round(cropH * scale)
      break
    }
  }
  // Never upscale beyond source unless explicitly using megapixels mode
  if (settings.resizeMode !== "megapixels" && (width > cropW || height > cropH)) {
    width = cropW
    height = cropH
  }
  return { width: Math.max(1, width), height: Math.max(1, height) }
}

function watermarkOrigin(
  position: WatermarkSettings["position"],
  width: number,
  height: number,
  boxW: number,
  boxH: number,
  pad: number
): { x: number; y: number } {
  let x = pad
  let y = height - boxH - pad
  if (position.includes("right")) x = width - boxW - pad
  if (position.includes("top")) y = pad
  if (position === "center") {
    x = (width - boxW) / 2
    y = (height - boxH) / 2
  }
  return { x, y }
}

/** Draws the text or image watermark. The logo blob is passed in (no storage). */
async function drawWatermark(
  ctx: OffscreenCanvasRenderingContext2D,
  width: number,
  height: number,
  settings: ExportSettings,
  logoBlob: Blob | null
): Promise<void> {
  const wm = settings.watermark
  if (!wm.enabled) return
  const kind = wm.kind ?? "text"
  const alpha = clamp(wm.opacity / 100, 0.02, 1)

  if (kind === "image") {
    if (!logoBlob) return
    let logo: ImageBitmap
    try {
      logo = await createImageBitmap(logoBlob)
    } catch {
      return // unreadable logo never fails the export
    }
    const boxW = Math.max(8, Math.round((width * wm.scale) / 100))
    const boxH = Math.round(boxW * (logo.height / Math.max(logo.width, 1)))
    const pad = Math.round(boxW * 0.15)
    const { x, y } = watermarkOrigin(wm.position, width, height, boxW, boxH, pad)
    ctx.globalAlpha = alpha
    ctx.shadowColor = "rgba(0,0,0,0.45)"
    ctx.shadowBlur = Math.max(2, boxW * 0.02)
    ctx.drawImage(logo, x, y, boxW, boxH)
    ctx.globalAlpha = 1
    ctx.shadowBlur = 0
    logo.close()
    return
  }

  if (!wm.text.trim()) return
  const fontSize = Math.max(12, Math.round((width * wm.scale) / 100))
  ctx.font = `500 ${fontSize}px Inter, system-ui, sans-serif`
  ctx.globalAlpha = alpha
  ctx.fillStyle = "#ffffff"
  ctx.shadowColor = "rgba(0,0,0,0.55)"
  ctx.shadowBlur = fontSize * 0.15
  const pad = Math.round(fontSize * 0.8)
  const metrics = ctx.measureText(wm.text)
  const { x, y } = watermarkOrigin(wm.position, width, height, metrics.width, fontSize, pad)
  ctx.fillText(wm.text, x, y + fontSize)
  ctx.globalAlpha = 1
  ctx.shadowBlur = 0
}

async function encodeCanvas(
  canvas: AnyCanvas,
  settings: ExportSettings,
  tiffTags: Record<string, Array<string | number>> = {}
): Promise<Blob> {
  const ppi = clamp(Math.round(settings.ppi), 72, 600)

  if (settings.format === "tiff") {
    const ctx = canvas.getContext("2d")
    if (!ctx) throw new Error("2D context unavailable for TIFF encode")
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
    const UTIF = await import("utif")
    const encoded = UTIF.encodeImage(new Uint8Array(imageData.data.buffer), canvas.width, canvas.height, {
      t282: [ppi],
      t283: [ppi],
      t296: [2],
      t305: ["LUMEN"],
      ...tiffTags
    })
    return new Blob([encoded], { type: "image/tiff" })
  }

  const blob = await canvas.convertToBlob({
    type: settings.format === "jpeg" ? "image/jpeg" : "image/png",
    quality: settings.format === "jpeg" ? clamp(settings.quality, 1, 100) / 100 : undefined
  })
  return applyOutputResolution(blob, ppi)
}

/**
 * Blends the watermark into a float RGBA buffer (bottom-up, 0..1) at its own
 * 8-bit precision. Drawing happens on a transparent 2D canvas; its alpha decides
 * where the render shows through, so the 16-bit photo keeps its precision
 * everywhere the watermark is transparent.
 */
async function blendWatermarkIntoFloat(
  float: { data: Float32Array; width: number; height: number },
  settings: ExportSettings,
  logoBlob: Blob | null
): Promise<void> {
  if (!settings.watermark.enabled) return
  const { data, width, height } = float
  const layer = new OffscreenCanvas(width, height)
  const ctx = layer.getContext("2d", { alpha: true })
  if (!ctx) return
  await drawWatermark(ctx, width, height, settings, logoBlob)
  const wm = ctx.getImageData(0, 0, width, height).data // top-down, 8-bit

  for (let y = 0; y < height; y++) {
    const srcRow = height - 1 - y // float is bottom-up; watermark is top-down
    for (let x = 0; x < width; x++) {
      const wi = (y * width + x) * 4
      const a = wm[wi + 3] / 255
      if (a === 0) continue
      const fi = (srcRow * width + x) * 4
      data[fi] = data[fi] * (1 - a) + (wm[wi] / 255) * a
      data[fi + 1] = data[fi + 1] * (1 - a) + (wm[wi + 1] / 255) * a
      data[fi + 2] = data[fi + 2] * (1 - a) + (wm[wi + 2] / 255) * a
    }
  }
}

/** Hand-encodes a float RGBA buffer as 16-bit PNG or TIFF. */
async function encodeHighBitDepth(
  float: { data: Float32Array; width: number; height: number },
  settings: ExportSettings,
  tiffTags: Record<string, Array<string | number>> = {}
): Promise<Blob> {
  const ppi = clamp(Math.round(settings.ppi), 72, 600)
  const { data, width, height } = float
  if (settings.format === "tiff") {
    const { encodeTiff16 } = await import("@helpers/image-encoders/tiff16")
    return encodeTiff16(data, width, height, ppi, tiffTags)
  }
  const { encodePng16 } = await import("@helpers/image-encoders/png16")
  return encodePng16(data, width, height, ppi)
}

/**
 * Splices metadata + the ICC profile into the finished JPEG/PNG. TIFF passes
 * through untouched (baseline IFD tags handle its metadata; it stays sRGB). JPEG
 * prefers a lossless copy of an original JPEG's Exif; failing that (RAW/PNG
 * source) it synthesises one. PNG always gets a synthesised `eXIf` chunk. A
 * wide-gamut JPEG/PNG then gets an APP2/iCCP ICC profile matching the pixels
 * color-convert.ts wrote.
 */
async function embedMetadata(
  blob: Blob,
  input: ComposeExportInput,
  target: { width: number; height: number }
): Promise<Blob> {
  const { settings } = input
  let out = blob

  // 1) EXIF
  if (settings.format === "jpeg") {
    if (input.originalForExif) {
      const { copyExifIntoJpeg } = await import("@helpers/exif-parser/jpeg-exif")
      out = await copyExifIntoJpeg(input.originalForExif, out)
    } else if (input.exifSource) {
      const { buildExifBlock, exifApp1Segment } = await import("@helpers/exif-parser/exif-writer")
      const tiff = buildExifBlock({ ...input.exifSource, width: target.width, height: target.height })
      const app1 = tiff && exifApp1Segment(tiff)
      if (app1) {
        const { injectJpegExifSegment } = await import("@helpers/exif-parser/jpeg-exif")
        out = new Blob([injectJpegExifSegment(new Uint8Array(await out.arrayBuffer()), app1) as BufferSource], {
          type: "image/jpeg"
        })
      }
    }
  } else if (settings.format === "png" && input.exifSource) {
    const { buildExifBlock, injectPngExif } = await import("@helpers/exif-parser/exif-writer")
    const tiff = buildExifBlock({ ...input.exifSource, width: target.width, height: target.height })
    if (tiff) {
      out = new Blob([injectPngExif(new Uint8Array(await out.arrayBuffer()), tiff) as BufferSource], {
        type: "image/png"
      })
    }
  }

  // 2) ICC profile (wide-gamut JPEG/PNG only; the pixels were already converted)
  if (settings.colorSpace !== "srgb" && (settings.format === "jpeg" || settings.format === "png")) {
    const { iccProfileFor } = await import("@helpers/image-encoders/icc-profiles")
    const profile = iccProfileFor(settings.colorSpace)
    if (profile) {
      const bytes = new Uint8Array(await out.arrayBuffer())
      if (settings.format === "jpeg") {
        const { injectJpegIcc } = await import("@helpers/image-encoders/icc-embed")
        out = new Blob([injectJpegIcc(bytes, profile) as BufferSource], { type: "image/jpeg" })
      } else {
        const { injectPngIcc } = await import("@helpers/image-encoders/icc-embed")
        out = new Blob([(await injectPngIcc(bytes, profile)) as BufferSource], { type: "image/png" })
      }
    }
  }

  return out
}

/** Drops any AI-mask textures a compose registered, so they never bleed. */
function clearMaskTextures(masks: Mask[]): void {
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
 */
export async function composeExport(input: ComposeExportInput): Promise<Blob> {
  const { source, editSettings, masks, settings } = input

  // Bake the 90° orientation into the source after retouch, so spots turn with
  // the content and all crop/aspect math below stays in the oriented frame.
  const oriented = orientSource(applyRetouch(source, editSettings.retouch), editSettings.geometry.orientation)
  const retouched = oriented
  const crop = croppedDimensions(oriented.width, oriented.height, editSettings, true)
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
    r.setImage(retouched)
    r.setLUT(input.lut)
    for (const { id, bitmap } of input.aiMaskBitmaps) r.setMaskBitmap(id, bitmap)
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
      retouched as CanvasImageSource,
      rect.x * oriented.width,
      rect.y * oriented.height,
      rect.width * oriented.width,
      rect.height * oriented.height,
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
    const { baselineTiffTags } = await import("@helpers/exif-parser/exif-writer")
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
