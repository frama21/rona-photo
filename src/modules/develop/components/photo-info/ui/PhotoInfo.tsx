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
import { useAppStore } from "@/app/stores"
import { RatingStars } from "@/shared/components/rating"
import { KeyValueList, KeyValueRow } from "@/shared/components/ui"
import { useLocale, useT } from "@/shared/i18n"
import { FLAG_LABEL } from "@/modules/develop/components/photo-info/constants/photo-info.constant"
import { cap } from "@/modules/develop/components/photo-info/helpers/photo-info.helper"

function Section({ title, children }: Readonly<{ title: string; children: React.ReactNode }>): React.JSX.Element {
  return (
    <div>
      <p className="mb-2 text-sm font-medium text-foreground">{title}</p>
      <KeyValueList>{children}</KeyValueList>
    </div>
  )
}

/** Read-only details of one photo: file, camera/exposure EXIF, catalog state, description. Used by the info dialog and the Develop left panel's Info tab. */
export function PhotoInfo({ image }: Readonly<{ image: ImageRecord }>): React.JSX.Element {
  const t = useT()
  const locale = useLocale()

  const { exif, dimensions, metadata } = image
  const location = metadata.location ?? exif.gps
  return (
    <div className="flex flex-col gap-4">
      <Section title={t("common.file")}>
        <KeyValueRow label={t("common.name")} value={image.fileName} />
        <KeyValueRow label={t("metadata.photo-info.path")} value={image.relativePath} />
        <KeyValueRow
          label={t("metadata.photo-info.type")}
          value={`${image.mimeType || "—"}${image.isRaw ? ", RAW" : ""}`}
        />
        <KeyValueRow label={t("common.size")} value={formatBytes(image.fileSize, locale)} />
        <KeyValueRow label={t("common.dimensions")} value={`${dimensions.width} × ${dimensions.height}`} />
        <KeyValueRow
          label={t("common.megapixels")}
          value={formatMegapixels(dimensions.width, dimensions.height, locale)}
        />
        <KeyValueRow label={t("metadata.photo-info.imported")} value={formatDate(image.importDate, locale)} />
      </Section>

      <Section title={t("metadata.photo-info.camera-exposure")}>
        <KeyValueRow label={t("common.camera")} value={exif.camera ?? "—"} />
        <KeyValueRow label={t("common.lens")} value={exif.lens ?? "—"} />
        <KeyValueRow label={t("common.focal")} value={formatFocalLength(exif.focalLength)} />
        <KeyValueRow label={t("common.aperture")} value={formatAperture(exif.aperture)} />
        <KeyValueRow label={t("common.shutter")} value={formatShutter(exif.shutter)} />
        <KeyValueRow label={t("common.iso")} value={exif.iso != null ? String(exif.iso) : "—"} />
        <KeyValueRow label={t("common.captured")} value={formatDate(image.captureDate, locale)} />
        <KeyValueRow
          label={t("common.color-space")}
          value={isPv2Raw(image) ? t("common.color-space-raw") : (exif.colorSpace ?? "—")}
        />
        <KeyValueRow label={t("common.gps")} value={formatCoordinates(location)} />
      </Section>

      <Section title={t("common.catalog")}>
        <dt className="self-center text-muted-foreground">{t("common.rating")}</dt>
        <dd className="-ml-1">
          <RatingStars
            rating={image.rating}
            onChange={r => useAppStore.getState().catalog.setRating([image.id], r)}
          />
        </dd>
        <KeyValueRow label={t("common.color-label-2")} value={cap(image.colorLabel)} />
        <KeyValueRow label={t("common.flag")} value={FLAG_LABEL[image.flag] ?? "—"} />
        <KeyValueRow
          label={t("common.keywords")}
          value={image.keywords.length > 0 ? image.keywords.join(", ") : "—"}
        />
      </Section>

      {(metadata.title || metadata.caption || metadata.copyright) && (
        <Section title={t("metadata.photo-info.description")}>
          {metadata.title ? <KeyValueRow label={t("common.title")} value={metadata.title} /> : null}
          {metadata.caption ? <KeyValueRow label={t("common.caption")} value={metadata.caption} /> : null}
          {metadata.copyright ? <KeyValueRow label={t("common.copyright")} value={metadata.copyright} /> : null}
        </Section>
      )}
    </div>
  )
}
