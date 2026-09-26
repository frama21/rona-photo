// @vitest-environment node
// Node's Blob implements arrayBuffer() and ships CompressionStream/UTIF works
// here; jsdom's Blob polyfill does not, and these encoders are DOM-independent.
import { describe, it, expect } from "vitest"
import { encodePng16 } from "@/core/codecs/encode/services/png16.service"
import { encodeTiff16 } from "@/core/codecs/encode/helpers/tiff16.helper"

/** A 2×2 RGBA float image, bottom-up (row 0 = bottom), values 0..1. */
function sample(): { data: Float32Array; width: number; height: number } {
  // bottom row: red, green ; top row: blue, white
  const data = new Float32Array([
    1, 0, 0, 1, /* bottom-left red */ 0, 1, 0, 1 /* bottom-right green */, 0, 0, 1, 1, /* top-left blue */ 1, 1, 1,
    1 /* top-right white */
  ])
  return { data, width: 2, height: 2 }
}

function u16be(bytes: Uint8Array, off: number): number {
  return (bytes[off] << 8) | bytes[off + 1]
}

describe("encodePng16", () => {
  it("writes a valid 16-bit RGB PNG (signature, IHDR, pHYs)", async () => {
    const blob = await encodePng16(sample().data, 2, 2, 300)
    expect(blob.type).toBe("image/png")
    const b = new Uint8Array(await blob.arrayBuffer())
    // PNG signature
    expect([...b.slice(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    // First chunk is IHDR at byte 8: length(4) 'IHDR'(4) then data
    expect(String.fromCharCode(b[12], b[13], b[14], b[15])).toBe("IHDR")
    const ihdr = 16
    expect((b[ihdr] << 24) | (b[ihdr + 1] << 16) | (b[ihdr + 2] << 8) | b[ihdr + 3]).toBe(2) // width
    expect(b[ihdr + 8]).toBe(16) // bit depth
    expect(b[ihdr + 9]).toBe(2) // color type RGB
    // pHYs chunk present (resolution stamped)
    const text = [...b].map(c => String.fromCharCode(c)).join("")
    expect(text.includes("pHYs")).toBe(true)
    expect(text.includes("IDAT")).toBe(true)
    expect(text.includes("IEND")).toBe(true)
  })

  it("round-trips the top-left pixel as blue after the row flip", async () => {
    if (typeof DecompressionStream === "undefined") return // env without streams
    const blob = await encodePng16(sample().data, 2, 2, 240)
    const b = new Uint8Array(await blob.arrayBuffer())
    // Find IDAT
    const text = [...b].map(c => String.fromCharCode(c)).join("")
    const idatPos = text.indexOf("IDAT")
    const len = (b[idatPos - 4] << 24) | (b[idatPos - 3] << 16) | (b[idatPos - 2] << 8) | b[idatPos - 1]
    const idat = b.subarray(idatPos + 4, idatPos + 4 + len)
    const stream = new Blob([idat as BufferSource]).stream().pipeThrough(new DecompressionStream("deflate"))
    const raw = new Uint8Array(await new Response(stream).arrayBuffer())
    // Row 0 (top of image) = float bottom row flipped → should be blue then white.
    // rowBytes = 1 filter + 2px*6 = 13; skip filter byte.
    const topLeft = { r: u16be(raw, 1), g: u16be(raw, 3), b: u16be(raw, 5) }
    expect(topLeft.b).toBe(65535)
    expect(topLeft.r).toBe(0)
  })
})

describe("encodeTiff16", () => {
  it("writes a big-endian 16-bit TIFF that UTIF can read back", async () => {
    const blob = encodeTiff16(sample().data, 2, 2, 300)
    expect(blob.type).toBe("image/tiff")
    const b = new Uint8Array(await blob.arrayBuffer())
    expect(b[0]).toBe(77) // 'M' — big-endian
    expect(b[1]).toBe(77)
    const UTIF = await import("utif")
    const ifds = UTIF.decode(b.buffer)
    expect(ifds.length).toBe(1)
    const ifd = ifds[0] as Record<string, unknown>
    expect(ifd.t258).toEqual([16, 16, 16]) // BitsPerSample
    expect(ifd.t256).toEqual([2]) // width
    expect(ifd.t257).toEqual([2]) // height
    expect(ifd.t277).toEqual([3]) // samples per pixel
  })
})
