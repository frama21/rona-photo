/**
 * Stamps the export resolution (PRD FR-EXP-002 "Resolution: 72–600 PPI") into
 * the encoded bytes.
 *
 * Canvas encoders have no resolution knob: `convertToBlob` writes a JFIF header
 * that says "square pixels, no unit" and a PNG with no pHYs chunk at all. So a
 * file exported at 300 PPI opened in InDesign or Photoshop would place at the
 * default 72, at four times the intended size. Both containers carry the field
 * in a fixed-layout header, so we patch it after encoding.
 *
 * TIFF is not handled here — UTIF takes XResolution/YResolution as IFD tags at
 * encode time (see export-service).
 */
import { crc32, u16, writeU16, writeU32 } from "@/core/helpers"

const SOI = 0xffd8
const APP0 = 0xffe0

/** JFIF APP0: marker(2) len(2) 'JFIF\0'(5) version(2) units(1) Xdens(2) Ydens(2) thumb(2) */
const JFIF_SEGMENT_BYTES = 18
const INCHES_PER_METRE = 39.3701

/**
 * A JFIF APP0 segment carrying the resolution in dots per inch.
 * @param ppi - The resolution.
 * @returns The segment's bytes.
 */
function jfifSegment(ppi: number): Uint8Array {
  const seg = new Uint8Array(JFIF_SEGMENT_BYTES)
  writeU16(seg, 0, APP0)
  writeU16(seg, 2, JFIF_SEGMENT_BYTES - 2) // length excludes the marker
  seg.set([0x4a, 0x46, 0x49, 0x46, 0x00], 4) // 'JFIF\0'
  seg[9] = 1 // major version
  seg[10] = 1 // minor version
  seg[11] = 1 // density unit: 1 = dots per inch
  writeU16(seg, 12, ppi)
  writeU16(seg, 14, ppi)
  seg[16] = 0 // no embedded thumbnail
  seg[17] = 0
  return seg
}

/**
 * Rewrites (or inserts) the JFIF APP0 density fields.
 * @param jpeg - The JPEG's bytes.
 * @param ppi - The resolution.
 * @returns The updated JPEG, or the input when it is not a JPEG.
 */
export function setJpegDensity(jpeg: Uint8Array, ppi: number): Uint8Array {
  if (jpeg.length < 4 || u16(jpeg, 0) !== SOI) return jpeg

  if (u16(jpeg, 2) === APP0 && u16(jpeg, 4) >= JFIF_SEGMENT_BYTES - 2) {
    const out = jpeg.slice()
    out[11] = 1
    writeU16(out, 12, ppi)
    writeU16(out, 14, ppi)
    return out
  }

  // No JFIF header (rare, but a bare EXIF-only JPEG is legal) — add one.
  const seg = jfifSegment(ppi)
  const out = new Uint8Array(jpeg.length + seg.length)
  out.set(jpeg.subarray(0, 2), 0)
  out.set(seg, 2)
  out.set(jpeg.subarray(2), 2 + seg.length)
  return out
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

/**
 * Whether bytes start with the PNG signature.
 * @param bytes - The file's bytes.
 * @returns True for a PNG.
 */
function isPng(bytes: Uint8Array): boolean {
  return bytes.length > 8 && PNG_SIGNATURE.every((byte, index) => bytes[index] === byte)
}

/**
 * Inserts a pHYs chunk carrying the resolution in pixels per metre.
 * @param png - The PNG's bytes.
 * @param ppi - The resolution.
 * @returns The updated PNG, or the input when it is not a PNG.
 */
export function setPngResolution(png: Uint8Array, ppi: number): Uint8Array {
  if (!isPng(png)) return png

  // pHYs must precede IDAT; walk the chunk list to find where that starts.
  let offset = 8
  let insertAt = -1
  while (offset + 8 <= png.length) {
    const length = (png[offset] << 24) | (png[offset + 1] << 16) | (png[offset + 2] << 8) | png[offset + 3]
    const type = String.fromCharCode(png[offset + 4], png[offset + 5], png[offset + 6], png[offset + 7])
    if (type === "pHYs" || type === "IDAT") {
      insertAt = offset
      // An encoder-written pHYs would be authoritative over ours; drop it.
      if (type === "pHYs") {
        const rest = png.subarray(offset + 12 + length)
        const head = png.subarray(0, offset)
        const merged = new Uint8Array(head.length + rest.length)
        merged.set(head, 0)
        merged.set(rest, head.length)
        return setPngResolution(merged, ppi)
      }
      break
    }
    if (length < 0) return png
    offset += 12 + length
  }
  if (insertAt < 0) return png

  const perMetre = Math.round(ppi * INCHES_PER_METRE)
  const chunk = new Uint8Array(21) // len(4) + 'pHYs'(4) + data(9) + crc(4)
  writeU32(chunk, 0, 9)
  chunk.set([0x70, 0x48, 0x59, 0x73], 4) // 'pHYs'
  writeU32(chunk, 8, perMetre)
  writeU32(chunk, 12, perMetre)
  chunk[16] = 1 // unit specifier: 1 = metre
  writeU32(chunk, 17, crc32(chunk.subarray(4, 17)))

  const out = new Uint8Array(png.length + chunk.length)
  out.set(png.subarray(0, insertAt), 0)
  out.set(chunk, insertAt)
  out.set(png.subarray(insertAt), insertAt + chunk.length)
  return out
}

/**
 * Returns `blob` with its resolution set to `ppi`. Unknown containers and
 * malformed bytes pass through untouched — a missing density field is a far
 * better outcome than a corrupted export.
 * @param blob - The exported file.
 * @param ppi - The resolution.
 * @returns The file with its resolution set, or unchanged.
 */
export async function applyOutputResolution(blob: Blob, ppi: number): Promise<Blob> {
  const rounded = Math.round(ppi)
  if (!Number.isFinite(rounded) || rounded <= 0) return blob
  try {
    const bytes = new Uint8Array(await blob.arrayBuffer())
    if (blob.type === "image/jpeg") {
      return new Blob([setJpegDensity(bytes, rounded) as BufferSource], { type: blob.type })
    }
    if (blob.type === "image/png") {
      return new Blob([setPngResolution(bytes, rounded) as BufferSource], { type: blob.type })
    }
    return blob
  } catch {
    return blob
  }
}
