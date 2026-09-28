import type { ImageRecord } from "@/shared/entities/image-record"
import type { ExportSettings, WatermarkSettings } from "@/shared/entities/preset"
import { useThumbnail } from "@/shared/services/catalog"
import { useWatermarkPreview } from "@/modules/export/hooks/use-watermark-preview.hook"
import { PositionGrid } from "./PositionGrid"
import { useT } from "@/shared/i18n"

/**
 * The first photo of the batch with the watermark drawn where it will land, and the nine position dots over it.
 * @param props - `record`, `settings`, `logoUrl`, `onPosition`.
 * @returns The preview.
 */
export function WatermarkPreview({
  record,
  settings,
  logoUrl,
  onPosition
}: Readonly<{
  record: ImageRecord
  settings: ExportSettings
  logoUrl: string | null
  onPosition: (position: WatermarkSettings["position"]) => void
}>) {
  const t = useT()
  const url = useThumbnail(record, "lg")
  const canvasRef = useWatermarkPreview(url, settings, logoUrl)
  return (
    <div className="flex justify-center rounded-md bg-canvas p-2">
      <div className="relative inline-block max-w-full">
        <canvas // NOSONAR: a live-drawn canvas preview; <img> has no drawing surface, role="img" + aria-label names it
          ref={canvasRef}
          role="img"
          aria-label={t("export.watermark.preview-alt", { name: record.fileName })}
          className="block max-h-[45vh] max-w-full rounded-sm bg-surface-hover"
          width={640}
          height={427}
        />
        <PositionGrid value={settings.watermark.position} onChange={onPosition} />
      </div>
    </div>
  )
}
