import { describe, it, expect } from "vitest"
import {
  rgbToHsl,
  hslToRgb,
  kelvinToRgb,
  whiteBalanceGains,
  srgbToLinear,
  linearToSrgb,
  luminance
} from "@/core/color/helpers/conversions.helpers"

describe("rgbToHsl / hslToRgb", () => {
  it("round-trips pure red", () => {
    const [h, s, l] = rgbToHsl(1, 0, 0)
    expect(h).toBeCloseTo(0)
    expect(s).toBeCloseTo(1)
    expect(l).toBeCloseTo(0.5)
    const [r, g, b] = hslToRgb(h, s, l)
    expect(r).toBeCloseTo(1)
    expect(g).toBeCloseTo(0)
    expect(b).toBeCloseTo(0)
  })

  it("handles achromatic gray", () => {
    const [h, s, l] = rgbToHsl(0.5, 0.5, 0.5)
    expect(h).toBe(0)
    expect(s).toBe(0)
    expect(l).toBeCloseTo(0.5)
  })

  it("round-trips arbitrary colors within tolerance", () => {
    for (const [r, g, b] of [
      [0.2, 0.4, 0.8],
      [0.9, 0.1, 0.5],
      [0.33, 0.66, 0.1]
    ]) {
      const [h, s, l] = rgbToHsl(r, g, b)
      const [r2, g2, b2] = hslToRgb(h, s, l)
      expect(r2).toBeCloseTo(r, 5)
      expect(g2).toBeCloseTo(g, 5)
      expect(b2).toBeCloseTo(b, 5)
    }
  })
})

describe("kelvinToRgb", () => {
  it("produces warm tones at low temperatures", () => {
    const [r, , b] = kelvinToRgb(2500)
    expect(r).toBeGreaterThan(b)
  })
  it("produces cool tones at high temperatures", () => {
    const [r, , b] = kelvinToRgb(20000)
    expect(b).toBeGreaterThan(r)
  })
  it("clamps out-of-range input", () => {
    expect(() => kelvinToRgb(100)).not.toThrow()
    expect(() => kelvinToRgb(99999)).not.toThrow()
  })
})

describe("whiteBalanceGains", () => {
  it("is near-neutral at the 5500K reference", () => {
    const [r, g, b] = whiteBalanceGains(5500, 0)
    expect(r).toBeCloseTo(g, 1)
    expect(g).toBeCloseTo(b, 1)
  })
  it("boosts red channel for warmer targets", () => {
    const warm = whiteBalanceGains(8000, 0)
    const cool = whiteBalanceGains(3500, 0)
    expect(warm[0] / warm[2]).toBeGreaterThan(1)
    expect(cool[0] / cool[2]).toBeLessThan(1)
  })
  it("shifts green for tint", () => {
    const magenta = whiteBalanceGains(5500, 100)
    const green = whiteBalanceGains(5500, -100)
    expect(magenta[1]).toBeLessThan(green[1])
  })
})

describe("sRGB transfer functions", () => {
  it("round-trips values", () => {
    for (const v of [0, 0.001, 0.04, 0.2, 0.5, 0.9, 1]) {
      expect(linearToSrgb(srgbToLinear(v))).toBeCloseTo(v, 6)
    }
  })
})

describe("luminance", () => {
  it("weights green highest", () => {
    expect(luminance(0, 1, 0)).toBeGreaterThan(luminance(1, 0, 0))
    expect(luminance(1, 0, 0)).toBeGreaterThan(luminance(0, 0, 1))
  })
})
