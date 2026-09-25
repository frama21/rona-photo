import type { ImageRecord } from "@/shared/entities/image-record"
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

const FLAG_LABEL: Record<string, string> = { none: "—", pick: "Pick", reject: "Reject" }

/**
 * Capitalises a value for display ("—" for none).
 * @param s - The value.
 * @returns The display text.
 */
function cap(s: string): string {
  return s === "none" ? "—" : s.charAt(0).toUpperCase() + s.slice(1)
}

function Row({ label, value }: { label: string; value: string }): React.JSX.Element {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 wrap-break-word text-right font-mono text-foreground">{value}</dd>
    </>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }): React.JSX.Element {
  return (
    <div>
      <p className="mb-1.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">{title}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-xs">{children}</dl>
    </div>
  )
}

/** Read-only details of one photo: file, camera/exposure EXIF, catalog state, description. Used by the info dialog and the Develop left panel's Info tab. */
export function PhotoInfo({ image }: { image: ImageRecord }): React.JSX.Element {
  const t = useT()
  const locale = useLocale()

  const { exif, dimensions, metadata } = image
  const location = metadata.location ?? exif.gps
  return (
    <div className="flex flex-col gap-4">
      <Section title={t("common.file")}>
        <Row label={t("common.name")} value={image.fileName} />
        <Row label={t("metadata.photo-info.path")} value={image.relativePath} />
        <Row
          label={t("metadata.photo-info.type")}
          value={`${image.mimeType || "—"}${image.isRaw ? " · RAW" : ""}`}
        />
        <Row label={t("common.size")} value={formatBytes(image.fileSize, locale)} />
        <Row label={t("common.dimensions")} value={`${dimensions.width} × ${dimensions.height}`} />
        <Row
          label={t("common.megapixels")}
          value={formatMegapixels(dimensions.width, dimensions.height, locale)}
        />
        <Row label={t("metadata.photo-info.imported")} value={formatDate(image.importDate, locale)} />
      </Section>

      <Section title={t("metadata.photo-info.camera-exposure")}>
        <Row label={t("common.camera")} value={exif.camera ?? "—"} />
        <Row label={t("common.lens")} value={exif.lens ?? "—"} />
        <Row label={t("common.focal")} value={formatFocalLength(exif.focalLength)} />
        <Row label={t("common.aperture")} value={formatAperture(exif.aperture)} />
        <Row label={t("common.shutter")} value={formatShutter(exif.shutter)} />
        <Row label={t("common.iso")} value={exif.iso != null ? String(exif.iso) : "—"} />
        <Row label={t("common.captured")} value={formatDate(image.captureDate, locale)} />
        <Row label={t("common.color-space")} value={exif.colorSpace ?? "—"} />
        <Row label={t("common.gps")} value={formatCoordinates(location)} />
      </Section>

      <Section title={t("common.catalog")}>
        <Row label={t("common.rating")} value={image.rating > 0 ? "★".repeat(image.rating) : "—"} />
        <Row label={t("common.color-label-2")} value={cap(image.colorLabel)} />
        <Row label={t("common.flag")} value={FLAG_LABEL[image.flag] ?? "—"} />
        <Row label={t("common.keywords")} value={image.keywords.length > 0 ? image.keywords.join(", ") : "—"} />
      </Section>

      {(metadata.title || metadata.caption || metadata.copyright) && (
        <Section title={t("metadata.photo-info.description")}>
          {metadata.title ? <Row label={t("common.title")} value={metadata.title} /> : null}
          {metadata.caption ? <Row label={t("common.caption")} value={metadata.caption} /> : null}
          {metadata.copyright ? <Row label={t("common.copyright")} value={metadata.copyright} /> : null}
        </Section>
      )}
    </div>
  )
}
