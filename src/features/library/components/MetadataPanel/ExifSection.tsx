import { effectiveLocation } from "./helpers/info-section.helpers"
import { isPv2Raw, type ImageRecord } from "@/shared/entities/image-record"
import {
  formatAperture,
  formatBytes,
  formatCoordinates,
  formatDate,
  formatFocalLength,
  formatMegapixels,
  formatShutter
} from "@/shared/helpers/format.helpers"
import { KeyValueList, KeyValueRow } from "@/shared/components/ui"
import { useLocale, useT } from "@/shared/i18n"

export function ExifSection({ image }: Readonly<{ image: ImageRecord }>) {
  const t = useT()
  const locale = useLocale()

  const { exif, dimensions } = image
  return (
    <KeyValueList>
      <KeyValueRow label={t("common.camera")} value={exif.camera ?? "—"} />
      <KeyValueRow label={t("common.lens")} value={exif.lens ?? "—"} />
      <KeyValueRow label={t("common.focal")} value={formatFocalLength(exif.focalLength)} />
      <KeyValueRow label={t("common.aperture")} value={formatAperture(exif.aperture)} />
      <KeyValueRow label={t("common.shutter")} value={formatShutter(exif.shutter)} />
      <KeyValueRow label={t("common.iso")} value={exif.iso != null ? String(exif.iso) : "—"} />
      <KeyValueRow label={t("common.dimensions")} value={`${dimensions.width} × ${dimensions.height}`} />
      <KeyValueRow
        label={t("common.megapixels")}
        value={formatMegapixels(dimensions.width, dimensions.height, locale)}
      />
      <KeyValueRow label={t("common.size")} value={formatBytes(image.fileSize, locale)} />
      <KeyValueRow label={t("common.captured")} value={formatDate(image.captureDate, locale)} />
      <KeyValueRow
        label={t("common.color-space")}
        value={isPv2Raw(image) ? t("common.color-space-raw") : (exif.colorSpace ?? "—")}
      />
      <KeyValueRow label={t("common.gps")} value={formatCoordinates(effectiveLocation(image))} />
    </KeyValueList>
  )
}
