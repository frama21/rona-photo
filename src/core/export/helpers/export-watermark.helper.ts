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
export function watermarkOrigin(
  position: WatermarkSettings["position"],
  width: number,
  height: number,
  boxW: number,
  boxH: number,
  pad: number
): { x: number; y: number } {
  // 3×3 grid: the first word is the row (top/center/bottom), the second the column; plain "center" is the middle.
  const [row, col = "center"] = position === "center" ? ["center", "center"] : position.split("-")
  const x = col === "left" ? pad : col === "right" ? width - boxW - pad : (width - boxW) / 2
  const y = row === "top" ? pad : row === "bottom" ? height - boxH - pad : (height - boxH) / 2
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
