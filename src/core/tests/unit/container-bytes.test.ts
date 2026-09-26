/** Byte-level container helpers (SRS-BL-009: exports carry density, ICC and EXIF). Safety net before the u16 consolidation (SRS-ARC-008). */
import { describe, it, expect } from "vitest"
import { crc32 } from "@/core/helpers"
import { setJpegDensity, setPngResolution } from "@/core/codecs/encode/helpers/resolution.helper"
import { injectJpegIcc } from "@/core/codecs/encode/helpers/icc-embed.helper"
import { extractJpegExifSegment, injectJpegExifSegment } from "@/core/codecs/exif/helpers/jpeg-exif.helper"

const u16 = (b: Uint8Array, o: number) => (b[o] << 8) | b[o + 1]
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

describe("setJpegDensity", () => {
  it("rewrites density in an existing JFIF header without changing the length", () => {
    const out = setJpegDensity(jpeg(JFIF), 300)
    expect(out).toHaveLength(jpeg(JFIF).length)
    expect(out[11]).toBe(1)
    expect([u16(out, 12), u16(out, 14)]).toEqual([300, 300])
  })

  it("inserts a JFIF header right after SOI when there is none (EXIF-only JPEG)", () => {
    const src = jpeg(EXIF)
    const out = setJpegDensity(src, 72)
    expect(out).toHaveLength(src.length + 18)
    expect(u16(out, 2)).toBe(0xffe0)
    expect([u16(out, 14), u16(out, 16)]).toEqual([72, 72]) // 2 bytes further in: the new segment starts after SOI
    expect(out.subarray(20, 20 + EXIF.length)).toEqual(EXIF)
  })

  it("leaves non-JPEG input untouched", () => {
    const junk = bytes(1, 2, 3, 4, 5)
    expect(setJpegDensity(junk, 300)).toBe(junk)
  })
})

describe("setPngResolution", () => {
  const chunk = (type: string, data: number[]) => {
    const t = [...type].map(c => c.charCodeAt(0))
    return [0, 0, 0, data.length, ...t, ...data, 0, 0, 0, 0]
  }
  const png = (...chunks: number[][]) => bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...chunks.flat())
  const find = (b: Uint8Array, type: string) => {
    for (let o = 8; o + 8 <= b.length; o += 12 + ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]))
      if (String.fromCharCode(...b.subarray(o + 4, o + 8)) === type) return o
    return -1
  }

  it("inserts pHYs before IDAT with pixels per metre and a valid CRC", () => {
    const out = setPngResolution(
      png(chunk("IHDR", new Array(13).fill(0)), chunk("IDAT", [1, 2, 3]), chunk("IEND", [])),
      300
    )
    const o = find(out, "pHYs")
    expect(o).toBeGreaterThan(0)
    expect(o).toBeLessThan(find(out, "IDAT"))
    const perMetre = ((out[o + 8] << 24) | (out[o + 9] << 16) | (out[o + 10] << 8) | out[o + 11]) >>> 0
    expect(perMetre).toBe(Math.round(300 / 0.0254))
    expect(out[o + 16]).toBe(1)
    const crc = ((out[o + 17] << 24) | (out[o + 18] << 16) | (out[o + 19] << 8) | out[o + 20]) >>> 0
    expect(crc).toBe(crc32(out.subarray(o + 4, o + 17)))
  })

  it("replaces an encoder-written pHYs instead of duplicating it", () => {
    const withPhys = png(
      chunk("IHDR", new Array(13).fill(0)),
      chunk("pHYs", new Array(9).fill(0)),
      chunk("IDAT", [1]),
      chunk("IEND", [])
    )
    const out = setPngResolution(withPhys, 72)
    expect(String.fromCharCode(...out).split("pHYs").length - 1).toBe(1)
    expect(out[find(out, "pHYs") + 11]).not.toBe(0)
  })

  it("passes non-PNG bytes through", () => {
    const junk = bytes(1, 2, 3, 4, 5, 6, 7, 8, 9)
    expect(setPngResolution(junk, 300)).toBe(junk)
  })
})

describe("injectJpegIcc", () => {
  it("adds one APP2 ICC_PROFILE segment after existing APPn segments, with a correct length", () => {
    const profile = bytes(9, 8, 7, 6)
    const out = injectJpegIcc(jpeg(JFIF), profile)
    const at = 2 + JFIF.length
    expect(u16(out, at)).toBe(0xffe2)
    expect(u16(out, at + 2)).toBe(16 + profile.length)
    expect(String.fromCharCode(...out.subarray(at + 4, at + 15))).toBe("ICC_PROFILE")
    expect([out[at + 16], out[at + 17]]).toEqual([1, 1])
    expect(out.subarray(at + 18, at + 22)).toEqual(profile)
    expect(out).toHaveLength(jpeg(JFIF).length + 18 + profile.length)
  })

  it("refuses a profile too large for a single segment and non-JPEG input", () => {
    const src = jpeg()
    expect(injectJpegIcc(src, new Uint8Array(0x10000))).toBe(src)
    const junk = bytes(1, 2, 3, 4)
    expect(injectJpegIcc(junk, bytes(1))).toBe(junk)
  })
})

describe("EXIF segment copy", () => {
  it("extracts the APP1/Exif segment whole, and only that one", () => {
    const seg = extractJpegExifSegment(jpeg(JFIF, EXIF))
    expect(seg).toEqual(EXIF)
  })

  it("returns null without EXIF, past SOS, or for truncated/foreign input", () => {
    expect(extractJpegExifSegment(jpeg(JFIF))).toBeNull()
    expect(extractJpegExifSegment(bytes(0xff, 0xd8, 0xff, 0xe1, 0x00, 0xff, 0x45))).toBeNull()
    expect(extractJpegExifSegment(bytes(1, 2, 3, 4))).toBeNull()
  })

  it("injects after a leading JFIF APP0, otherwise straight after SOI", () => {
    const a = injectJpegExifSegment(jpeg(JFIF), EXIF)
    expect(a.subarray(2 + JFIF.length, 2 + JFIF.length + EXIF.length)).toEqual(EXIF)
    const b = injectJpegExifSegment(jpeg(), EXIF)
    expect(b.subarray(2, 2 + EXIF.length)).toEqual(EXIF)
    expect(extractJpegExifSegment(a)).toEqual(EXIF)
  })
})
