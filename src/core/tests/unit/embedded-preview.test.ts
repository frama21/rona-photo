import { describe, expect, it } from "vitest"
import { findEmbeddedJpegs } from "@/core/codecs/decode/helpers/embedded-preview.helpers"

/** A structurally valid JPEG: SOI, APP0, SOF(n), SOS, `scan` entropy bytes, EOI. */
function jpeg(scan: number, sof = 0xc0): number[] {
  const seg = (m: number, body: number[]) => [0xff, m, (body.length + 2) >> 8, (body.length + 2) & 0xff, ...body]
  const entropy: number[] = []
  for (let i = 0; i < scan; i++) {
    // Include byte stuffing (FF 00) and a restart marker (FF D0): neither ends the scan.
    if (i % 997 === 0) entropy.push(0xff, 0x00)
    else if (i % 1499 === 0) entropy.push(0xff, 0xd0)
    else entropy.push((i * 31) & 0x7f)
  }
  return [
    0xff,
    0xd8,
    ...seg(0xe0, [0x4a, 0x46]),
    ...seg(sof, [8, 0, 16, 0, 16, 3]),
    ...seg(0xda, [1, 1, 0]),
    ...entropy,
    0xff,
    0xd9
  ]
}

describe("findEmbeddedJpegs (RAW fallback when LibRaw cannot run)", () => {
  it("finds previews inside arbitrary RAW bytes, largest first, and skips lossless raw data and thumbnails", () => {
    const junk = (n: number) => Array.from({ length: n }, (_, i) => (i * 7) & 0xff)
    const small = jpeg(40_000)
    const big = jpeg(90_000)
    const lossless = jpeg(120_000, 0xc3) // CR2-style sensor data: not a preview
    const thumb = jpeg(2_000) // below the size floor
    const parts = [junk(500), small, junk(300), lossless, junk(100), big, junk(50), thumb, junk(10)]
    const bytes = new Uint8Array(parts.flat())

    const found = findEmbeddedJpegs(bytes)
    expect(found).toHaveLength(2)
    expect(found[0].end - found[0].start).toBe(big.length)
    expect(found[1].end - found[1].start).toBe(small.length)
    for (const r of found) {
      expect([bytes[r.start], bytes[r.start + 1]]).toEqual([0xff, 0xd8])
      expect([bytes[r.end - 2], bytes[r.end - 1]]).toEqual([0xff, 0xd9])
    }
  })

  it("rejects a truncated stream instead of reading past the end", () => {
    const cut = jpeg(30_000).slice(0, 20_000)
    expect(findEmbeddedJpegs(new Uint8Array(cut))).toEqual([])
  })
})
