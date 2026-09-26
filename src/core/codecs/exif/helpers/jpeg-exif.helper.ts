/**
 * JPEG APP1 (EXIF) segment copy — canvas re-encode strips metadata, so for
 * JPEG originals we splice the original EXIF block into the exported file
 * (PRD FR-EXP-002 Metadata: All).
 */

import { u16 } from "@/core/helpers"
import { SOI, APP0, APP1 } from "@/core/codecs/exif/constants/jpeg-exif.constant"

/**
 * Extracts the complete APP1/Exif segment (marker + length + payload).
 * @param bytes - The JPEG's bytes.
 * @returns The segment, or null when there is none.
 */
export function extractJpegExifSegment(bytes: Uint8Array): Uint8Array | null {
  if (bytes.length < 4 || u16(bytes, 0) !== SOI) return null
  let offset = 2
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) return null
    const marker = u16(bytes, offset)
    if (marker === 0xffda /* SOS — image data starts, no more headers */) return null
    const segLength = u16(bytes, offset + 2)
    if (segLength < 2 || offset + 2 + segLength > bytes.length) return null
    if (
      marker === APP1 &&
      segLength >= 8 &&
      bytes[offset + 4] === 0x45 && // 'E'
      bytes[offset + 5] === 0x78 && // 'x'
      bytes[offset + 6] === 0x69 && // 'i'
      bytes[offset + 7] === 0x66 // 'f'
    ) {
      return bytes.slice(offset, offset + 2 + segLength)
    }
    offset += 2 + segLength
  }
  return null
}

/**
 * Inserts an APP1 segment right after SOI (and after JFIF APP0 when present).
 * @param jpeg - The JPEG's bytes.
 * @param app1 - The APP1 segment.
 * @returns The JPEG with the segment, or unchanged.
 */
export function injectJpegExifSegment(jpeg: Uint8Array, app1: Uint8Array): Uint8Array {
  if (jpeg.length < 4 || u16(jpeg, 0) !== SOI) return jpeg
  let insertAt = 2
  // Keep a leading JFIF APP0 first (spec ordering)
  if (u16(jpeg, 2) === APP0) {
    const app0Length = u16(jpeg, 4)
    insertAt = 4 + app0Length
  }
  const out = new Uint8Array(jpeg.length + app1.length)
  out.set(jpeg.subarray(0, insertAt), 0)
  out.set(app1, insertAt)
  out.set(jpeg.subarray(insertAt), insertAt + app1.length)
  return out
}

/**
 * Copies EXIF from a source JPEG into an exported JPEG blob (best effort).
 * @param sourceJpeg - The original JPEG.
 * @param exported - The exported JPEG.
 * @returns The exported JPEG with EXIF, or unchanged.
 */
export async function copyExifIntoJpeg(sourceJpeg: Blob, exported: Blob): Promise<Blob> {
  try {
    const src = new Uint8Array(await sourceJpeg.arrayBuffer())
    const app1 = extractJpegExifSegment(src)
    if (!app1) return exported
    const out = injectJpegExifSegment(new Uint8Array(await exported.arrayBuffer()), app1)
    return new Blob([out as BufferSource], { type: "image/jpeg" })
  } catch {
    return exported
  }
}
