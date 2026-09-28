// @vitest-environment node
// Node's Blob implements arrayBuffer() and UTIF works here; jsdom's Blob
// polyfill does not, and this encoder is DOM-independent.
import { describe, it, expect } from "vitest"
import { encodeDngBestEffort } from "@/core/codecs/encode/helpers/dng.helper"

/** A 2×2 top-down RGBA8 image (canvas getImageData order). */
function sample(): Uint8ClampedArray {
  // top row: red, green ; bottom row: blue, white
  return new Uint8ClampedArray([
    255, 0, 0, 255, /* top-left red */ 0, 255, 0, 255 /* top-right green */, 0, 0, 255, 255,
    /* bottom-left blue */ 255, 255, 255, 255 /* bottom-right white */
  ])
}

describe("encodeDngBestEffort", () => {
  it("writes a big-endian 16-bit RGB TIFF with DNG identity tags", async () => {
    const blob = encodeDngBestEffort(sample(), 2, 2, 300)
    expect(blob.type).toBe("image/x-adobe-dng")
    const b = new Uint8Array(await blob.arrayBuffer())

    // Big-endian header
    expect(b[0]).toBe(77) // 'M'
    expect(b[1]).toBe(77)
    expect((b[2] << 8) | b[3]).toBe(42) // magic

    const UTIF = await import("utif")
    const ifds = UTIF.decode(b.buffer)
    expect(ifds).toHaveLength(1)
    const ifd = ifds[0] as Record<string, unknown>

    expect(ifd.t256).toEqual([2]) // width
    expect(ifd.t257).toEqual([2]) // height
    expect(ifd.t258).toEqual([16, 16, 16]) // BitsPerSample
    expect(ifd.t262).toEqual([2]) // Photometric = RGB (stays openable)
    expect(ifd.t277).toEqual([3]) // SamplesPerPixel

    // DNG identity tags (UTIF returns BYTE arrays as a typed array)
    expect(Array.from(ifd.t50706 as ArrayLike<number>)).toEqual([1, 4, 0, 0]) // DNGVersion 1.4
    expect(Array.from(ifd.t50707 as ArrayLike<number>)).toEqual([1, 2, 0, 0]) // DNGBackwardVersion 1.2
    expect(String(ifd.t50708)).toContain("LUMEN Enhanced") // UniqueCameraModel
  })

  it("promotes 8-bit samples to 16-bit and preserves pixel order (no flip)", async () => {
    const blob = encodeDngBestEffort(sample(), 2, 2, 240)
    const b = new Uint8Array(await blob.arrayBuffer())
    const UTIF = await import("utif")
    const ifds = UTIF.decode(b.buffer)
    UTIF.decodeImage(b.buffer, ifds[0])
    const rgba = UTIF.toRGBA8(ifds[0]) // Uint8Array, top-down
    // Top-left pixel stays red (255 = 65535 >> 8).
    expect([rgba[0], rgba[1], rgba[2]]).toEqual([255, 0, 0])
    // Bottom-right pixel stays white.
    const br = (2 * 2 - 1) * 4
    expect([rgba[br], rgba[br + 1], rgba[br + 2]]).toEqual([255, 255, 255])
  })
})
