/** Byte-level container helpers (SRS-BL-009): CRC and the Exif segment the streaming JPEG copies from a JPEG original. */
import { describe, it, expect } from "bun:test"
import { crc32 } from "../../../../helpers/bytes.helpers"
import { extractJpegExifSegment } from "../../../exif/helpers/jpeg-exif.helpers"

const bytes = (...n: number[]) => new Uint8Array(n)
/** SOI + optional APP segments + SOS + EOI. */
const jpeg = (...segments: Uint8Array[]) => {
  const parts = [bytes(0xff, 0xd8), ...segments, bytes(0xff, 0xda, 0x00, 0x02, 0xff, 0xd9)]
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let o = 0
  for (const p of parts) {
    out.set(p, o)
    o += p.length
  }
  return out
}
const app = (marker: number, payload: number[]) => bytes(0xff, marker, 0, payload.length + 2, ...payload)
const JFIF = app(0xe0, [0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]) // 16 bytes payload -> length 16
const EXIF = app(0xe1, [0x45, 0x78, 0x69, 0x66, 0, 0, 1, 2, 3])

describe("crc32", () => {
  it("matches the standard check value", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926)
    expect(crc32(new Uint8Array())).toBe(0)
  })
})

describe("EXIF segment copy", () => {
  it("extracts the APP1/Exif segment whole, and only that one", () => {
    const seg = extractJpegExifSegment(jpeg(JFIF, EXIF))
    expect(seg).toEqual(EXIF)
  })

  it("returns null without EXIF, past SOS, or for truncated/foreign input", () => {
    expect(extractJpegExifSegment(jpeg(JFIF))).toBeNull()
    expect(extractJpegExifSegment(bytes(0xff, 0xd8, ...JFIF))).toBeNull() // ends without SOS
    expect(extractJpegExifSegment(bytes(0xff, 0xd8, 0xff, 0xe1, 0x00, 0xff, 0x45))).toBeNull()
    expect(extractJpegExifSegment(bytes(1, 2, 3, 4))).toBeNull()
  })
})
