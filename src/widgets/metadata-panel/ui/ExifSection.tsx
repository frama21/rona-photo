import { effectiveLocation } from "./InfoSection"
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

function ExifRow({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="truncate text-right text-foreground" title={value}>
        {value}
      </dd>
    </>
  )
}

export function ExifSection({ image }: { image: ImageRecord }) {
  const { exif, dimensions } = image
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 font-mono text-xs">
      <ExifRow label="Camera" value={exif.camera ?? "—"} />
      <ExifRow label="Lens" value={exif.lens ?? "—"} />
      <ExifRow label="Focal" value={formatFocalLength(exif.focalLength)} />
      <ExifRow label="Aperture" value={formatAperture(exif.aperture)} />
      <ExifRow label="Shutter" value={formatShutter(exif.shutter)} />
      <ExifRow label="ISO" value={exif.iso != null ? String(exif.iso) : "—"} />
      <ExifRow label="Dimensions" value={`${dimensions.width} × ${dimensions.height}`} />
      <ExifRow label="Megapixels" value={formatMegapixels(dimensions.width, dimensions.height)} />
      <ExifRow label="Size" value={formatBytes(image.fileSize)} />
      <ExifRow label="Captured" value={formatDate(image.captureDate)} />
      <ExifRow label="Color Space" value={exif.colorSpace ?? "—"} />
      <ExifRow label="GPS" value={formatCoordinates(effectiveLocation(image))} />
    </dl>
  )
}
