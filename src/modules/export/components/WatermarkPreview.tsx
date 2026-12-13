import type { ImageRecord } from "@/shared/entities/image-record"
import type { ExportSettings, WatermarkSettings } from "@/shared/entities/preset"
import { useThumbnail } from "@/shared/services/catalog"
import { useWatermarkPreview } from "@/modules/export/hooks/use-watermark-preview.hook"
import { PositionGrid } from "./PositionGrid"
import { useT } from "@/shared/i18n"

/**
 * The first photo of the batch with the watermark drawn where it will land, and the nine position dots over it.
 * @param props - `record`, `settings`, `onPosition`.
 * @returns The preview.
 */
export function WatermarkPreview({
  record,
  settings,
  onPosition
}: Readonly<{
  record: ImageRecord
  settings: ExportSettings
  onPosition: (position: WatermarkSettings["position"]) => void
}>) {
  const t = useT()
  const url = useThumbnail(record, "lg")
  const canvasRef = useWatermarkPreview(url, settings)
  return (
    <div className="relative mx-auto aspect-[3/2] w-full max-w-md overflow-hidden rounded-md bg-canvas">
      <canvas // NOSONAR: a live-drawn canvas preview; <img> has no drawing surface, role="img" + aria-label names it
        ref={canvasRef}
        role="img"
        aria-label={t("export.watermark.preview-alt", { name: record.fileName })}
        className="absolute inset-0 block h-full w-full rounded-sm object-contain"
        width={640}
        height={427}
      />
      <PositionGrid value={settings.watermark.position} onChange={onPosition} />
    </div>
  )
}
