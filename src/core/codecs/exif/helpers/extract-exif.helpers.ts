/** EXIF metadata extraction via exifreader (PRD FR-META-004). */
import type { ExifData } from "@/core/entities/image-record"

/**
 * A finite number from an EXIF value.
 * @param value - The tag value.
 * @returns The number, or undefined.
 */
function num(value: unknown): number | undefined {
  const n = Number(value)
  return Number.isFinite(n) ? n : undefined
}

/**
 * Parses "1/250" or numeric exposure time into seconds.
 * @param desc - The tag's text description.
 * @param value - The tag's raw value.
 * @returns The exposure time in seconds.
 */
function parseShutter(desc: string | undefined, value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (Array.isArray(value) && value.length === 2 && Number(value[1]) !== 0) {
    return Number(value[0]) / Number(value[1])
  }
  if (desc?.includes("/")) {
    const [a, b] = desc.split("/").map(Number)
    if (Number.isFinite(a) && Number.isFinite(b) && b !== 0) return a / b
  }
  return num(desc)
}

/**
 * EXIF DateTimeOriginal "YYYY:MM:DD HH:MM:SS" → ISO string.
 * @param raw - The EXIF date text.
 * @returns The ISO date, or undefined when invalid.
 */
function parseExifDate(raw: string | undefined): string | undefined {
  if (!raw) return undefined
  const m = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(raw)
  if (!m) return undefined
  const d = new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`)
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString()
}

/**
 * Pixels per inch from EXIF XResolution and ResolutionUnit (2 = inch, 3 = centimetre, 1/absent = no unit, taken as
 * inch like most readers do).
 * @param xRes - XResolution: a number, a [numerator, denominator] pair, or its text.
 * @param unit - ResolutionUnit.
 * @returns Whole PPI, or undefined when absent or not plausible (outside 1–10000).
 */
export function resolutionPpi(xRes: unknown, unit: unknown): number | undefined {
  let v: number | undefined
  if (Array.isArray(xRes) && xRes.length === 2 && Number(xRes[1]) !== 0) v = Number(xRes[0]) / Number(xRes[1])
  else v = num(xRes)
  if (v === undefined || !Number.isFinite(v)) return undefined
  const ppi = Number(unit) === 3 ? v * 2.54 : v
  return ppi >= 1 && ppi <= 10000 ? Math.round(ppi) : undefined
}

/**
 * Reads camera, lens, exposure, date, orientation, GPS and descriptive tags from an image file (exifreader, loaded lazily).
 * @param file - The image file.
 * @returns The EXIF data; empty when unreadable.
 */
export async function extractExif(file: File): Promise<ExifData> {
  try {
    // Lazy: exifreader only loads when an import actually runs (bundle budget)
    // Composable build: the formats we decode and only the tags read below (a whole Exif group is 25 KB gzip).
    const [{ createReader }, formats, T] = await Promise.all([
      import("exifreader/core"),
      import("exifreader/formats"),
      import("exifreader/tags/exif")
    ])
    const tags = await createReader({
      formats: [formats.jpeg, formats.png, formats.tiff, formats.webp, formats.heic, formats.avif, formats.jxl],
      tags: [
        T.Make,
        T.Model,
        T.LensModel,
        T.Lens,
        T.ISOSpeedRatings,
        T.FNumber,
        T.ExposureTime,
        T.FocalLength,
        T.DateTimeOriginal,
        T.DateTime,
        T.ColorSpace,
        T.Orientation,
        T.XResolution,
        T.ResolutionUnit,
        T.GPSLatitude,
        T.GPSLatitudeRef,
        T.GPSLongitude,
        T.GPSLongitudeRef
      ]
    }).load(file, { expanded: false })

    const make = tags.Make?.description?.trim()
    const model = tags.Model?.description?.trim()
    const camera = model && make && !model.startsWith(make) ? `${make} ${model}` : (model ?? make)

    const gpsLat = num(tags.GPSLatitude?.description)
    const gpsLng = num(tags.GPSLongitude?.description)
    const latRef = tags.GPSLatitudeRef?.description ?? ""
    const lngRef = tags.GPSLongitudeRef?.description ?? ""

    return {
      camera,
      lens: tags.LensModel?.description ?? tags.Lens?.description,
      iso: num(tags.ISOSpeedRatings?.description ?? tags.ISOSpeedRatings?.value),
      aperture: num(tags.FNumber?.description?.replace(/^f\//i, "")),
      shutter: parseShutter(tags.ExposureTime?.description, tags.ExposureTime?.value),
      focalLength: num(tags.FocalLength?.description?.replace(/mm$/i, "")),
      dateTime: parseExifDate(tags.DateTimeOriginal?.description) ?? parseExifDate(tags.DateTime?.description),
      colorSpace: tags.ColorSpace?.description,
      orientation: num(tags.Orientation?.value),
      ppi: resolutionPpi(tags.XResolution?.value ?? tags.XResolution?.description, tags.ResolutionUnit?.value),
      gps:
        gpsLat !== undefined && gpsLng !== undefined
          ? {
              lat: latRef.toLowerCase().startsWith("south") ? -gpsLat : gpsLat,
              lng: lngRef.toLowerCase().startsWith("west") ? -gpsLng : gpsLng
            }
          : undefined
    }
  } catch {
    return {}
  }
}
