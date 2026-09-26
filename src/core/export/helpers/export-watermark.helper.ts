import { clamp } from "@/core/helpers"
import type { ExportSettings, WatermarkSettings } from "@/shared/entities/preset"

/**
 * Top-left corner of the watermark box for a position.
 * @param position - The watermark position.
 * @param width - Image width.
 * @param height - Image height.
 * @param boxW - Watermark width.
 * @param boxH - Watermark height.
 * @param pad - Margin from the edges.
 * @returns The x and y of the box.
 */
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

/**
 * Draws the text or image watermark. The logo blob is passed in (no storage).
 * @param ctx - The 2D context of the rendered photo.
 * @param width - Image width.
 * @param height - Image height.
 * @param settings - The export settings (watermark part).
 * @param logoBlob - The logo, for an image watermark.
 */
export async function drawWatermark(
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

/**
 * Blends the watermark into a float RGBA buffer (bottom-up, 0..1) at its own
 * 8-bit precision. Drawing happens on a transparent 2D canvas; its alpha decides
 * where the render shows through, so the 16-bit photo keeps its precision
 * everywhere the watermark is transparent.
 * @param float - The float pixels (mutated).
 * @param settings - The export settings (watermark part).
 * @param logoBlob - The logo, for an image watermark.
 */
export async function blendWatermarkIntoFloat(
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
