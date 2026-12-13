import { useEffect, useRef } from "react"
import type { ExportSettings } from "@/shared/entities/preset"
import { drawWatermark } from "@/core/export/helpers/export-watermark.helpers"
import { recordError } from "@/shared/services/error-log.service"
import { errorMessage } from "@/core/helpers/error-message.helpers"
import { watermarkLogo } from "@/features/export/services/export.service"
import { bitmapFromUrl } from "@/features/export/services/export-access.service"

/**
 * Draws a photo's thumbnail with the watermark on top, with the same `drawWatermark` the export uses (sizes are
 * relative to the photo's width, so the preview matches the file). Redraws when the watermark settings change.
 * @param imageUrl - The thumbnail URL, or null while it loads.
 * @param settings - The export settings (watermark part).
 * @returns A ref for the canvas to draw into.
 */
export function useWatermarkPreview(imageUrl: string | null, settings: ExportSettings) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const wm = settings.watermark
  useEffect(() => {
    if (!imageUrl) return
    let cancelled = false
    void (async () => {
      // No fetch(): the CSP blocks fetching blob: URLs in production.
      const bitmap = await bitmapFromUrl(imageUrl)
      const logo = (wm.kind ?? "text") === "image" && wm.imageRef ? await watermarkLogo(wm.imageRef) : null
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
    })().catch(err => recordError(`Watermark preview: ${errorMessage(err)}`))
    return () => {
      cancelled = true
    }
    // The watermark fields are what the drawing depends on.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [imageUrl, wm.kind, wm.text, wm.imageRef, wm.position, wm.opacity, wm.scale])
  return canvasRef
}
