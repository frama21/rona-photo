/** EXIF metadata extraction via exifreader (PRD FR-META-004). */
import type { ExifData } from "@/shared/entities/image-record"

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
  const m = raw.match(/^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/)
  if (!m) return undefined
  const d = new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`)
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString()
}

/**
 * Reads camera, lens, exposure, date, orientation, GPS and descriptive tags from an image file (exifreader, loaded lazily).
 * @param file - The image file.
 * @returns The EXIF data; empty when unreadable.
 */
export async function extractExif(file: File): Promise<ExifData> {
  try {
    // Lazy: exifreader only loads when an import actually runs (bundle budget)
    const { default: ExifReader } = await import("exifreader")
    const tags = await ExifReader.load(file, { async: true })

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
      focalLength: num(tags.FocalLength?.description?.replace(/\s*mm$/i, "")),
      dateTime: parseExifDate(tags.DateTimeOriginal?.description) ?? parseExifDate(tags.DateTime?.description),
      colorSpace: tags.ColorSpace?.description,
      orientation: num(tags.Orientation?.value),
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
