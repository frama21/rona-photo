import { useEffect, useRef } from "react"
import type { ExportSettings } from "@/shared/entities/preset"
import { drawWatermark } from "@/core/export/helpers/export-watermark.helper"

/**
 * Draws a photo's thumbnail with the watermark on top, with the same `drawWatermark` the export uses (sizes are
 * relative to the photo's width, so the preview matches the file). Redraws when the watermark settings change.
 * @param imageUrl - The thumbnail URL, or null while it loads.
 * @param settings - The export settings (watermark part).
 * @param logoUrl - The logo's object URL for an image watermark.
 * @returns A ref for the canvas to draw into.
 */
export function useWatermarkPreview(imageUrl: string | null, settings: ExportSettings, logoUrl: string | null) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const wm = settings.watermark
  useEffect(() => {
    if (!imageUrl) return
    let cancelled = false
    void (async () => {
      const bitmap = await createImageBitmap(await (await fetch(imageUrl)).blob())
      const logo = logoUrl ? await (await fetch(logoUrl)).blob() : null
      const layer = new OffscreenCanvas(bitmap.width, bitmap.height)
      const ctx = layer.getContext("2d")!
      ctx.drawImage(bitmap, 0, 0)
      await drawWatermark(
        ctx,
        bitmap.width,
        bitmap.height,
        { ...settings, watermark: { ...wm, enabled: true } },
        logo
      )
      const canvas = canvasRef.current
      if (!cancelled && canvas) {
        canvas.width = bitmap.width
        canvas.height = bitmap.height
        canvas.getContext("2d")?.drawImage(layer, 0, 0)
      }
      bitmap.close()
    })().catch(() => undefined)
    return () => {
      cancelled = true
    }
    // The watermark fields are what the drawing depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageUrl, logoUrl, wm.kind, wm.text, wm.imageRef, wm.position, wm.opacity, wm.scale])
  return canvasRef
}
