import { describe, it, expect } from "vitest"
import { convert16BitRGBAInPlace, convert8BitRGBAInPlace } from "../../export/helpers/color-convert.helpers"

describe("convert16BitRGBAInPlace", () => {
  it("is an exact no-op for sRGB", () => {
    const data = new Uint16Array([13107, 39321, 58982, 65535, 6553, 26214, 45874, 32767])
    const before = [...data]
    convert16BitRGBAInPlace(data, "srgb")
    expect([...data]).toEqual(before)
  })

  it("preserves neutral grays (D65→D65, no tint)", () => {
    for (const space of ["adobe-rgb", "display-p3"] as const) {
      const data = new Uint16Array([32768, 32768, 32768, 65535])
      convert16BitRGBAInPlace(data, space)
      expect(Math.abs(data[0] - data[1])).toBeLessThanOrEqual(2)
      expect(Math.abs(data[1] - data[2])).toBeLessThanOrEqual(2)
      expect(data[3]).toBe(65535) // alpha untouched
    }
  })

  it("keeps sRGB red pure in Adobe RGB (shared red primary → g=b=0)", () => {
    const data = new Uint16Array([65535, 0, 0, 65535])
    convert16BitRGBAInPlace(data, "adobe-rgb")
    expect(data[0]).toBeGreaterThan(32768)
    expect(data[1]).toBeLessThanOrEqual(1)
    expect(data[2]).toBeLessThanOrEqual(1)
  })

  it("keeps sRGB white as white (1,1,1)→(1,1,1)", () => {
    const data = new Uint16Array([65535, 65535, 65535, 65535])
    convert16BitRGBAInPlace(data, "display-p3")
    expect(Math.min(data[0], data[1], data[2])).toBeGreaterThanOrEqual(65530)
  })
})

describe("convert8BitRGBAInPlace", () => {
  it("no-op for sRGB; preserves gray + white otherwise", () => {
    const srgb = new Uint8ClampedArray([10, 128, 250, 255])
    const before = [...srgb]
    convert8BitRGBAInPlace(srgb, "srgb")
    expect([...srgb]).toEqual(before)

    const gray = new Uint8ClampedArray([128, 128, 128, 255])
    convert8BitRGBAInPlace(gray, "adobe-rgb")
    expect(Math.abs(gray[0] - gray[1])).toBeLessThanOrEqual(1)
    expect(Math.abs(gray[1] - gray[2])).toBeLessThanOrEqual(1)

    const white = new Uint8ClampedArray([255, 255, 255, 255])
    convert8BitRGBAInPlace(white, "display-p3")
    expect(white[0]).toBe(255)
    expect(white[1]).toBe(255)
    expect(white[2]).toBe(255)
  })
})
