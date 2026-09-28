import { effectiveLocation } from "./helpers/info-section.helper"
import { isPv2Raw, type ImageRecord } from "@/shared/entities/image-record"
import {
  formatAperture,
  formatBytes,
  formatCoordinates,
  formatDate,
  formatFocalLength,
  formatMegapixels,
  formatShutter
} from "@/shared/helpers/format.helper"
import { useLocale, useT } from "@/shared/i18n"

function ExifRow({ label, value }: Readonly<{ label: string; value: string }>) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="truncate text-right text-foreground" title={value}>
        {value}
      </dd>
    </>
  )
}

export function ExifSection({ image }: Readonly<{ image: ImageRecord }>) {
  const t = useT()
  const locale = useLocale()

  const { exif, dimensions } = image
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 font-mono text-xs">
      <ExifRow label={t("common.camera")} value={exif.camera ?? "—"} />
      <ExifRow label={t("common.lens")} value={exif.lens ?? "—"} />
      <ExifRow label={t("common.focal")} value={formatFocalLength(exif.focalLength)} />
      <ExifRow label={t("common.aperture")} value={formatAperture(exif.aperture)} />
      <ExifRow label={t("common.shutter")} value={formatShutter(exif.shutter)} />
      <ExifRow label={t("common.iso")} value={exif.iso != null ? String(exif.iso) : "—"} />
      <ExifRow label={t("common.dimensions")} value={`${dimensions.width} × ${dimensions.height}`} />
      <ExifRow
        label={t("common.megapixels")}
        value={formatMegapixels(dimensions.width, dimensions.height, locale)}
      />
      <ExifRow label={t("common.size")} value={formatBytes(image.fileSize, locale)} />
      <ExifRow label={t("common.captured")} value={formatDate(image.captureDate, locale)} />
      <ExifRow
        label={t("common.color-space")}
        value={isPv2Raw(image) ? t("common.color-space-raw") : (exif.colorSpace ?? "—")}
      />
      <ExifRow label={t("common.gps")} value={formatCoordinates(effectiveLocation(image))} />
    </dl>
  )
}
