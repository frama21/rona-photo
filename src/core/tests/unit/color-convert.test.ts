import { describe, it, expect } from "vitest"
import { convertFloatRGBAInPlace, convert8BitRGBAInPlace } from "../../export/helpers/color-convert.helper"

describe("convertFloatRGBAInPlace", () => {
  it("is an exact no-op for sRGB", () => {
    const data = new Float32Array([0.2, 0.6, 0.9, 1, 0.1, 0.4, 0.7, 0.5])
    const before = [...data]
    convertFloatRGBAInPlace({ data, width: 2, height: 1 }, "srgb")
    expect([...data]).toEqual(before)
  })

  it("preserves neutral grays (D65→D65, no tint)", () => {
    for (const space of ["adobe-rgb", "display-p3"] as const) {
      const data = new Float32Array([0.5, 0.5, 0.5, 1])
      convertFloatRGBAInPlace({ data, width: 1, height: 1 }, space)
      expect(data[0]).toBeCloseTo(data[1], 5)
      expect(data[1]).toBeCloseTo(data[2], 5)
      expect(data[3]).toBe(1) // alpha untouched
    }
  })

  it("keeps sRGB red pure in Adobe RGB (shared red primary → g=b=0)", () => {
    const data = new Float32Array([1, 0, 0, 1])
    convertFloatRGBAInPlace({ data, width: 1, height: 1 }, "adobe-rgb")
    expect(data[0]).toBeGreaterThan(0.5)
    expect(data[1]).toBeCloseTo(0, 5)
    expect(data[2]).toBeCloseTo(0, 5)
  })

  it("keeps sRGB white as white (1,1,1)→(1,1,1)", () => {
    const data = new Float32Array([1, 1, 1, 1])
    convertFloatRGBAInPlace({ data, width: 1, height: 1 }, "display-p3")
    expect(data[0]).toBeCloseTo(1, 4)
    expect(data[1]).toBeCloseTo(1, 4)
    expect(data[2]).toBeCloseTo(1, 4)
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
