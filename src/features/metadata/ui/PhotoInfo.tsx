import type { ImageRecord } from "@engine/domain/image-record"
import {
  formatAperture,
  formatBytes,
  formatCoordinates,
  formatDate,
  formatFocalLength,
  formatMegapixels,
  formatShutter
} from "@shared/lib/format"

const FLAG_LABEL: Record<string, string> = { none: "—", pick: "Pick", reject: "Reject" }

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
      <p className="mb-1.5 text-xs font-medium uppercase tracking-wider text-muted-foreground/70">{title}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-xs">{children}</dl>
    </div>
  )
}

/** Read-only details of one photo: file, camera/exposure EXIF, catalog state, description. Used by the info dialog and the Develop left panel's Info tab. */
export function PhotoInfo({ image }: { image: ImageRecord }): React.JSX.Element {
  const { exif, dimensions, metadata } = image
  const location = metadata.location ?? exif.gps
  return (
    <div className="flex flex-col gap-4">
      <Section title="File">
        <Row label="Name" value={image.fileName} />
        <Row label="Path" value={image.relativePath} />
        <Row label="Type" value={`${image.mimeType || "—"}${image.isRaw ? " · RAW" : ""}`} />
        <Row label="Size" value={formatBytes(image.fileSize)} />
        <Row label="Dimensions" value={`${dimensions.width} × ${dimensions.height}`} />
        <Row label="Megapixels" value={formatMegapixels(dimensions.width, dimensions.height)} />
        <Row label="Imported" value={formatDate(image.importDate)} />
      </Section>

      <Section title="Camera & Exposure">
        <Row label="Camera" value={exif.camera ?? "—"} />
        <Row label="Lens" value={exif.lens ?? "—"} />
        <Row label="Focal" value={formatFocalLength(exif.focalLength)} />
        <Row label="Aperture" value={formatAperture(exif.aperture)} />
        <Row label="Shutter" value={formatShutter(exif.shutter)} />
        <Row label="ISO" value={exif.iso != null ? String(exif.iso) : "—"} />
        <Row label="Captured" value={formatDate(image.captureDate)} />
        <Row label="Color Space" value={exif.colorSpace ?? "—"} />
        <Row label="GPS" value={formatCoordinates(location)} />
      </Section>

      <Section title="Catalog">
        <Row label="Rating" value={image.rating > 0 ? "★".repeat(image.rating) : "—"} />
        <Row label="Color label" value={cap(image.colorLabel)} />
        <Row label="Flag" value={FLAG_LABEL[image.flag] ?? "—"} />
        <Row label="Keywords" value={image.keywords.length > 0 ? image.keywords.join(", ") : "—"} />
      </Section>

      {(metadata.title || metadata.caption || metadata.copyright) && (
        <Section title="Description">
          {metadata.title ? <Row label="Title" value={metadata.title} /> : null}
          {metadata.caption ? <Row label="Caption" value={metadata.caption} /> : null}
          {metadata.copyright ? <Row label="Copyright" value={metadata.copyright} /> : null}
        </Section>
      )}
    </div>
  )
}
