/**
 * JPEG APP1 (EXIF) segment extraction: a JPEG original exported with "All" metadata (and location) has its own
 * Exif segment copied verbatim into the streamed JPEG (PRD FR-EXP-002 Metadata: All).
 */

import { u16 } from "@/core/helpers"
import { SOI, APP1 } from "@/core/codecs/exif/constants/jpeg-exif.constants"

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
