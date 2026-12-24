import { fileTypeName, isPv2Raw, type ImageRecord } from "@/core/entities/image-record"
import {
  formatAperture,
  formatBytes,
  formatCoordinates,
  formatDate,
  formatFocalLength,
  formatMegapixels,
  formatShutter
} from "@/shared/helpers"
import { KeyValueList, KeyValueRow } from "@/shared/components/ui"
import { useLocale, useT } from "@/shared/i18n"
import { CatalogControls } from "@/shared/components/rating"
import { useCatalogMarks } from "@/shared/services/catalog"
import { APP_SHORT_NAMES } from "@/shared/constants"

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
  const marks = useCatalogMarks(image)

  const { exif, dimensions, metadata } = image
  const location = metadata.location ?? exif.gps
  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="mb-2 text-sm font-medium text-foreground">{t("common.catalog")}</p>
        <CatalogControls image={image} {...marks} />
        <div className="mt-4">
          <KeyValueList>
            <KeyValueRow
              label={t("common.keywords")}
              value={image.keywords.length > 0 ? image.keywords.join(", ") : "—"}
            />
          </KeyValueList>
        </div>
      </div>

      <Section title={t("common.file")}>
        <KeyValueRow label={t("common.name")} value={image.fileName} />
        <KeyValueRow label={t("metadata.photo-info.path")} value={image.relativePath} />
        <KeyValueRow
          label={t("metadata.photo-info.type")}
          value={`${fileTypeName(image) || "—"}${image.isRaw ? ", RAW" : ""}`}
        />
        {image.fromEmbeddedPreview && (
          <KeyValueRow
            label={t("metadata.photo-info.note")}
            value={`${t("metadata.embedded-preview.title")}. ${t("metadata.embedded-preview.body")}`}
          />
        )}
        <KeyValueRow label={t("common.size")} value={formatBytes(image.fileSize, locale)} />
        <KeyValueRow label={t("common.dimensions")} value={`${dimensions.width} × ${dimensions.height}`} />
        <KeyValueRow
          label={t("common.megapixels")}
          value={formatMegapixels(dimensions.width, dimensions.height, locale)}
        />
        <KeyValueRow label={t("metadata.photo-info.imported")} value={formatDate(image.importDate, locale)} />
        {image.source && (
          <KeyValueRow
            label={t("metadata.photo-info.from")}
            value={`${image.source.path.split("/").at(-1)} · ${APP_SHORT_NAMES[image.source.app] ?? image.source.app}`}
            title={image.source.path}
          />
        )}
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
