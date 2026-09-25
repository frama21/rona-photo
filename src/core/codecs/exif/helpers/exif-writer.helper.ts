/**
 * EXIF synthesis (PRD FR-EXP-002 "Metadata: All / Copyright"). The canvas and
 * our hand-rolled PNG/TIFF encoders emit no metadata, and a RAW original has no
 * JPEG APP1 to copy — so for every non-JPEG→JPEG export we BUILD a standard
 * TIFF/Exif byte stream from the catalog's parsed `exif` + editable metadata and
 * embed it per container:
 *
 *   - JPEG → an APP1 "Exif\0\0" segment (see jpeg-exif.ts injector)
 *   - PNG  → an `eXIf` chunk (the raw TIFF stream, no "Exif\0\0" prefix)
 *   - TIFF → baseline IFD tags merged into the encoder (see baselineTiffTags)
 *
 * The Orientation tag is deliberately never written: the export is already
 * rendered upright, so any value but 1 would make a viewer double-rotate it.
 */
import type { ExifData, EditableMetadata } from "@/shared/entities/image-record"
import { crc32, writeU32 } from "@/core/helpers"

export type ExifWriteMode = "all" | "copyright"

export interface ExifWriteSource {
  exif: ExifData
  metadata: EditableMetadata
  mode: ExifWriteMode
  /** GPS is written only when this is true, and only in "all" mode (SRS-NFR-017: default omits location). */
  includeLocation: boolean
  /** Final output pixel size, written as Exif PixelXDimension/PixelYDimension. */
  width?: number
  height?: number
}

const LE = true
const SOFTWARE = "LUMEN"

// -- TIFF field encoders ------------------------------------------------------
// TIFF value types: 1 BYTE, 2 ASCII, 3 SHORT, 4 LONG, 5 RATIONAL, 7 UNDEFINED.

interface RawField {
  tag: number
  type: 1 | 2 | 3 | 4 | 5 | 7
  count: number
  payload: Uint8Array
}

/**
 * An ASCII field (NUL-terminated).
 * @param tag - The tag id.
 * @param value - The text.
 * @returns The field.
 */
function ascii(tag: number, value: string): RawField {
  const bytes = new TextEncoder().encode(value)
  const payload = new Uint8Array(bytes.length + 1) // NUL terminator (counted)
  payload.set(bytes, 0)
  return { tag, type: 2, count: payload.length, payload }
}

/**
 * A SHORT field.
 * @param tag - The tag id.
 * @param values - The values.
 * @returns The field.
 */
function shortField(tag: number, values: number[]): RawField {
  const payload = new Uint8Array(values.length * 2)
  const dv = new DataView(payload.buffer)
  values.forEach((v, i) => dv.setUint16(i * 2, v & 0xffff, LE))
  return { tag, type: 3, count: values.length, payload }
}

/**
 * A LONG field.
 * @param tag - The tag id.
 * @param values - The values.
 * @returns The field.
 */
function longField(tag: number, values: number[]): RawField {
  const payload = new Uint8Array(values.length * 4)
  const dv = new DataView(payload.buffer)
  values.forEach((v, i) => dv.setUint32(i * 4, v >>> 0, LE))
  return { tag, type: 4, count: values.length, payload }
}

/**
 * A RATIONAL field.
 * @param tag - The tag id.
 * @param values - Numerator and denominator pairs.
 * @returns The field.
 */
function rationalField(tag: number, values: Array<[number, number]>): RawField {
  const payload = new Uint8Array(values.length * 8)
  const dv = new DataView(payload.buffer)
  values.forEach(([n, d], i) => {
    dv.setUint32(i * 8, Math.max(0, Math.round(n)) >>> 0, LE)
    dv.setUint32(i * 8 + 4, Math.max(1, Math.round(d)) >>> 0, LE)
  })
  return { tag, type: 5, count: values.length, payload }
}

/**
 * An UNDEFINED (raw bytes) field.
 * @param tag - The tag id.
 * @param bytes - The bytes.
 * @returns The field.
 */
function undefinedField(tag: number, bytes: Uint8Array): RawField {
  return { tag, type: 7, count: bytes.length, payload: bytes }
}

/**
 * A positive photographic quantity as a TIFF rational with a sane denominator.
 * @param value - The quantity.
 * @returns Numerator and denominator.
 */
function toRational(value: number): [number, number] {
  if (!Number.isFinite(value) || value <= 0) return [0, 1]
  if (Number.isInteger(value)) return [value, 1]
  if (value < 1) return [1, Math.min(Math.round(1 / value), 1_000_000)]
  return [Math.round(value * 1000), 1000]
}

/**
 * deg/min/sec rationals for one GPS coordinate magnitude.
 * @param coord - Latitude or longitude in decimal degrees.
 * @returns Degrees, minutes and seconds as rationals.
 */
function gpsDms(coord: number): Array<[number, number]> {
  const abs = Math.abs(coord)
  const deg = Math.floor(abs)
  const minFull = (abs - deg) * 60
  const min = Math.floor(minFull)
  const sec = (minFull - min) * 60
  return [
    [deg, 1],
    [min, 1],
    [Math.round(sec * 1000), 1000]
  ]
}

/**
 * ISO "2024-01-02T03:04:05Z" → EXIF "2024:01:02 03:04:05" (local-agnostic).
 * @param iso - The date, ISO 8601.
 * @returns The EXIF date, or undefined when invalid.
 */
function toExifDate(iso: string | undefined): string | undefined {
  if (!iso) return undefined
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return undefined
  /**
   * Zero-pads to two digits.
   * @param n - The number.
   * @returns The padded string.
   */
  const p = (n: number): string => String(n).padStart(2, "0")
  return `${d.getFullYear()}:${p(d.getMonth() + 1)}:${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

// -- IFD layout ---------------------------------------------------------------

const HEADER_BYTES = 8

/**
 * Bytes an IFD takes, including its out-of-line data.
 * @param fields - The IFD's fields.
 * @returns The size in bytes.
 */
function ifdByteLength(fields: RawField[]): number {
  let len = 2 + fields.length * 12 + 4
  for (const f of fields) {
    if (f.payload.length > 4) len += f.payload.length + (f.payload.length & 1) // word-align
  }
  return len
}

/**
 * Writes one IFD (entries sorted by tag) + its external data at `base`.
 * @param dv - View over the output.
 * @param u8 - The output bytes.
 * @param base - Offset of the IFD.
 * @param fields - Its fields.
 * @param nextIfd - Offset of the next IFD, or 0.
 */
function writeIfd(dv: DataView, u8: Uint8Array, base: number, fields: RawField[], nextIfd: number): void {
  const sorted = [...fields].sort((a, b) => a.tag - b.tag)
  dv.setUint16(base, sorted.length, LE)
  let entryOff = base + 2
  let dataOff = base + 2 + sorted.length * 12 + 4
  for (const f of sorted) {
    dv.setUint16(entryOff, f.tag, LE)
    dv.setUint16(entryOff + 2, f.type, LE)
    dv.setUint32(entryOff + 4, f.count, LE)
    if (f.payload.length <= 4) {
      u8.set(f.payload, entryOff + 8) // inline, left-justified (rest stays 0)
    } else {
      dv.setUint32(entryOff + 8, dataOff, LE)
      u8.set(f.payload, dataOff)
      dataOff += f.payload.length + (f.payload.length & 1)
    }
    entryOff += 12
  }
  dv.setUint32(base + 2 + sorted.length * 12, nextIfd, LE)
}

/**
 * Builds a complete little-endian TIFF/Exif byte stream, or null when there is
 * nothing worth writing. This is the payload a JPEG APP1 carries after
 * "Exif\0\0", and exactly what a PNG `eXIf` chunk carries verbatim.
 * @param src - The EXIF, metadata and metadata mode to write.
 * @returns The TIFF/Exif bytes, or null.
 */
export function buildExifBlock(src: ExifWriteSource): Uint8Array | null {
  const { exif, metadata, mode } = src
  const ifd0: RawField[] = []
  const exifIfd: RawField[] = []
  const gpsIfd: RawField[] = []

  ifd0.push(ascii(0x0131, SOFTWARE)) // Software

  const description = metadata.caption?.trim() || metadata.title?.trim()
  if (description) ifd0.push(ascii(0x010e, description)) // ImageDescription
  if (metadata.copyright?.trim()) ifd0.push(ascii(0x8298, metadata.copyright.trim())) // Copyright

  if (mode === "all") {
    if (exif.camera) {
      // exif.camera is "Make Model"; TIFF wants them split, but a single Model
      // tag round-trips cleanly in every viewer, so keep it whole under Model.
      ifd0.push(ascii(0x0110, exif.camera)) // Model
    }
    const exifDate = toExifDate(exif.dateTime)
    if (exifDate) ifd0.push(ascii(0x0132, exifDate)) // DateTime

    // Exif sub-IFD content (camera exposure data). Collected first so we only
    // spend an Exif IFD + ExifVersion/ColorSpace markers when there is real data.
    const exifData: RawField[] = []
    if (exif.shutter !== undefined) exifData.push(rationalField(0x829a, [toRational(exif.shutter)])) // ExposureTime
    if (exif.aperture !== undefined) exifData.push(rationalField(0x829d, [toRational(exif.aperture)])) // FNumber
    if (exif.iso !== undefined) exifData.push(shortField(0x8827, [Math.min(exif.iso, 0xffff)])) // ISOSpeedRatings
    if (exifDate) exifData.push(ascii(0x9003, exifDate)) // DateTimeOriginal
    if (exif.focalLength !== undefined) exifData.push(rationalField(0x920a, [toRational(exif.focalLength)])) // FocalLength
    if (exif.lens) exifData.push(ascii(0xa434, exif.lens)) // LensModel
    if (src.width) exifData.push(longField(0xa002, [src.width])) // PixelXDimension
    if (src.height) exifData.push(longField(0xa003, [src.height])) // PixelYDimension

    if (exifData.length) {
      exifIfd.push(undefinedField(0x9000, new Uint8Array([0x30, 0x32, 0x33, 0x31]))) // ExifVersion "0231"
      // ColorSpace: 1 = sRGB, 0xFFFF = uncalibrated.
      exifIfd.push(shortField(0xa001, [exif.colorSpace === "Adobe RGB" ? 0xffff : 1]))
      exifIfd.push(...exifData)
    }

    // GPS IFD (metadata override wins over the camera's own reading) — opt-in only (SRS-NFR-017)
    const loc = src.includeLocation ? (metadata.location ?? exif.gps) : undefined
    if (loc) {
      gpsIfd.push(undefinedField(0x0000, new Uint8Array([2, 3, 0, 0]))) // GPSVersionID (BYTE type)
      gpsIfd[gpsIfd.length - 1].type = 1
      gpsIfd.push(ascii(0x0001, loc.lat >= 0 ? "N" : "S")) // GPSLatitudeRef
      gpsIfd.push(rationalField(0x0002, gpsDms(loc.lat))) // GPSLatitude
      gpsIfd.push(ascii(0x0003, loc.lng >= 0 ? "E" : "W")) // GPSLongitudeRef
      gpsIfd.push(rationalField(0x0004, gpsDms(loc.lng))) // GPSLongitude
    }
  }

  // Pointer fields are added last so we can patch their offsets once the
  // preceding IFDs' sizes are known.
  let exifPointer: RawField | null = null
  let gpsPointer: RawField | null = null
  if (exifIfd.length) {
    exifPointer = longField(0x8769, [0]) // ExifIFDPointer (patched below)
    ifd0.push(exifPointer)
  }
  if (gpsIfd.length) {
    gpsPointer = longField(0x8825, [0]) // GPSInfoIFDPointer (patched below)
    ifd0.push(gpsPointer)
  }

  // Nothing but our Software marker → not worth an Exif block.
  if (ifd0.length <= 1 && !exifIfd.length && !gpsIfd.length) return null

  const ifd0Len = ifdByteLength(ifd0)
  const exifOffset = HEADER_BYTES + ifd0Len
  const exifLen = exifIfd.length ? ifdByteLength(exifIfd) : 0
  const gpsOffset = exifOffset + exifLen
  const gpsLen = gpsIfd.length ? ifdByteLength(gpsIfd) : 0

  if (exifPointer) writeU32LE(exifPointer.payload, exifOffset)
  if (gpsPointer) writeU32LE(gpsPointer.payload, gpsOffset)

  const total = HEADER_BYTES + ifd0Len + exifLen + gpsLen
  const u8 = new Uint8Array(total)
  const dv = new DataView(u8.buffer)

  // TIFF header: "II" (little-endian), 42, offset to IFD0.
  u8[0] = 0x49
  u8[1] = 0x49
  dv.setUint16(2, 42, LE)
  dv.setUint32(4, HEADER_BYTES, LE)

  writeIfd(dv, u8, HEADER_BYTES, ifd0, 0)
  if (exifIfd.length) writeIfd(dv, u8, exifOffset, exifIfd, 0)
  if (gpsIfd.length) writeIfd(dv, u8, gpsOffset, gpsIfd, 0)

  return u8
}

/**
 * Writes a little-endian 32-bit value at the start of `target`.
 * @param target - The bytes to write into.
 * @param value - The value.
 */
function writeU32LE(target: Uint8Array, value: number): void {
  const dv = new DataView(target.buffer, target.byteOffset, target.byteLength)
  dv.setUint32(0, value >>> 0, LE)
}

// -- Container wrappers -------------------------------------------------------

/**
 * Wraps a TIFF/Exif stream as a JPEG APP1 segment, or null if too big to fit.
 * @param tiff - The TIFF/Exif stream.
 * @returns The APP1 segment, or null.
 */
export function exifApp1Segment(tiff: Uint8Array): Uint8Array | null {
  const payloadLen = 6 + tiff.length // "Exif\0\0" + tiff
  if (payloadLen + 2 > 0xffff) return null // APP1 length field is 16-bit
  const seg = new Uint8Array(2 + 2 + payloadLen)
  seg[0] = 0xff
  seg[1] = 0xe1 // APP1
  seg[2] = ((payloadLen + 2) >> 8) & 0xff
  seg[3] = (payloadLen + 2) & 0xff
  seg.set([0x45, 0x78, 0x69, 0x66, 0x00, 0x00], 4) // "Exif\0\0"
  seg.set(tiff, 10)
  return seg
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

/**
 * Inserts an `eXIf` chunk (verbatim TIFF stream) right after IHDR.
 * @param png - The PNG's bytes.
 * @param tiff - The TIFF/Exif stream.
 * @returns The PNG with EXIF, or unchanged.
 */
export function injectPngExif(png: Uint8Array, tiff: Uint8Array): Uint8Array {
  if (png.length < 8 || !PNG_SIGNATURE.every((b, i) => png[i] === b)) return png
  // IHDR is always the first chunk: 8 sig + 4 len + 4 type + 13 data + 4 crc.
  const insertAt = 8 + 12 + 13
  if (insertAt > png.length) return png

  const chunk = new Uint8Array(12 + tiff.length)
  writeU32(chunk, 0, tiff.length)
  chunk.set([0x65, 0x58, 0x49, 0x66], 4) // 'eXIf'
  chunk.set(tiff, 8)
  writeU32(chunk, 8 + tiff.length, crc32(chunk.subarray(4, 8 + tiff.length)))

  const out = new Uint8Array(png.length + chunk.length)
  out.set(png.subarray(0, insertAt), 0)
  out.set(chunk, insertAt)
  out.set(png.subarray(insertAt), insertAt + chunk.length)
  return out
}

/**
 * Baseline TIFF6 tags (UTIF `t<tag>` map) carrying the descriptive + rights +
 * camera-identity metadata a TIFF can hold without an Exif sub-IFD. Exposure
 * and GPS are Exif-private and are not representable here — an acceptable limit
 * for the TIFF target (JPEG/PNG carry the full block).
 * @param src - The EXIF, metadata and metadata mode to write.
 * @returns UTIF tag map.
 */
export function baselineTiffTags(src: ExifWriteSource): Record<string, Array<string | number>> {
  const { exif, metadata, mode } = src
  const tags: Record<string, Array<string | number>> = {}
  const description = metadata.caption?.trim() || metadata.title?.trim()
  if (description) tags.t270 = [description] // ImageDescription
  if (metadata.copyright?.trim()) tags.t33432 = [metadata.copyright.trim()] // Copyright
  if (mode === "all") {
    if (exif.camera) tags.t272 = [exif.camera] // Model
    const exifDate = toExifDate(exif.dateTime)
    if (exifDate) tags.t306 = [exifDate] // DateTime
  }
  return tags
}
