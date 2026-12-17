/** Reading what LibRaw reports about a RAW file: its metadata as RONA's EXIF, and a check on its thumbnail bytes. */

import type { ExifData } from "@/core/entities/image-record"

/**
 * Degrees, minutes and seconds to signed decimal degrees.
 * @param dms - Degrees, minutes, seconds.
 * @param ref - Hemisphere: N/S/E/W.
 * @returns Decimal degrees, or undefined when invalid.
 */
function gpsToDecimal(
  dms: [number, number, number] | undefined,
  ref: string | null | undefined
): number | undefined {
  if (!dms) return undefined
  const [d, m, s] = dms
  if (![d, m, s].every(n => Number.isFinite(n))) return undefined
  const dec = d + m / 60 + s / 3600
  return ref === "S" || ref === "W" ? -dec : dec
}

/**
 * A LibRaw number when it is set and positive.
 * @param v - The value.
 * @returns The value, or undefined for missing / zero / negative.
 */
function positive(v: number | undefined): number | undefined {
  return v && v > 0 ? v : undefined
}

/**
 * LibRaw's timestamp (a Date or Unix seconds) as an ISO string.
 * @param t - The timestamp.
 * @returns The ISO string, or undefined when missing or invalid.
 */
function timestampToIso(t: Date | number | undefined): string | undefined {
  if (!t) return undefined
  const d = t instanceof Date ? t : new Date(Number(t) * 1000)
  return !Number.isNaN(d.getTime()) && d.getTime() > 0 ? d.toISOString() : undefined
}

/**
 * Maps LibRaw metadata to RONA's EXIF shape.
 * @param meta - LibRaw's metadata.
 * @returns The EXIF data.
 */
export function mapMetadata(meta: Record<string, unknown> | undefined): ExifData {
  if (!meta) return {}
  const m = meta as {
    camera_make?: string
    camera_model?: string
    iso_speed?: number
    shutter?: number
    aperture?: number
    focal_len?: number
    timestamp?: Date | number
    flip?: number
    lens?: { Lens?: string }
    gps_data?: {
      latitude: [number, number, number]
      longitude: [number, number, number]
      latref: string | null
      longref: string | null
      gpsparsed: boolean
    }
  }
  const make = m.camera_make?.trim()
  const model = m.camera_model?.trim()
  const camera = model && make && !model.startsWith(make) ? `${make} ${model}` : (model ?? make)

  const dateTime = timestampToIso(m.timestamp)

  const lat = m.gps_data?.gpsparsed ? gpsToDecimal(m.gps_data.latitude, m.gps_data.latref) : undefined
  const lng = m.gps_data?.gpsparsed ? gpsToDecimal(m.gps_data.longitude, m.gps_data.longref) : undefined

  return {
    camera,
    lens: m.lens?.Lens || undefined,
    iso: positive(m.iso_speed) === undefined ? undefined : Math.round(m.iso_speed as number),
    shutter: positive(m.shutter),
    aperture: positive(m.aperture),
    focalLength: positive(m.focal_len),
    dateTime,
    orientation: typeof m.flip === "number" ? m.flip : undefined,
    gps: lat !== undefined && lng !== undefined ? { lat, lng } : undefined
  }
}

/**
 * Whether bytes start with a JPEG start-of-image marker.
 * @param data - The bytes.
 * @returns True for a JPEG.
 */
export function isJpeg(data: Uint8Array): boolean {
  return data.length > 4 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff
}
