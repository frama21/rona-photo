import { describe, it, expect } from "bun:test"
import { deltaE2000, imageDeltaE, srgbToLab } from "../../support/delta-e"

describe("ΔE2000 (Sharma et al. 2005 reference pairs)", () => {
  it.each([
    [[50, 2.6772, -79.7751], [50, 0, -82.7485], 2.0425],
    [[50, 3.1571, -77.2803], [50, 0, -82.7485], 2.8615],
    [[50, 2.5, 0], [50, 0, -2.5], 4.3065],
    [[50, -1, 2], [50, 0, 0], 2.3669],
    [[60.2574, -34.0099, 36.2677], [60.4626, -34.1751, 39.4387], 1.2644],
    [[2.0776, 0.0795, -1.135], [0.9033, -0.0636, -0.5514], 0.9082]
  ] as const)("%j vs %j = %f", (x, y, expected) => {
    expect(deltaE2000([...x] as [number, number, number], [...y] as [number, number, number])).toBeCloseTo(
      expected,
      3
    )
    expect(deltaE2000([...y] as [number, number, number], [...x] as [number, number, number])).toBeCloseTo(
      expected,
      3
    )
  })

  it("is zero for identical colours and converts the sRGB primaries to known Lab values", () => {
    expect(deltaE2000([40, 10, -20], [40, 10, -20])).toBe(0)
    const [l, a, b] = srgbToLab(255, 255, 255)
    expect(l).toBeCloseTo(100, 1)
    expect(Math.abs(a) + Math.abs(b)).toBeLessThan(0.05)
    expect(srgbToLab(0, 0, 0)[0]).toBeCloseTo(0, 5)
    const red = srgbToLab(255, 0, 0)
    expect(red[0]).toBeCloseTo(53.24, 1)
    expect(red[1]).toBeCloseTo(80.09, 1)
  })

  it("imageDeltaE reports the mean and p95 of two RGBA images, and rejects different sizes", () => {
    const a = new Uint8ClampedArray([10, 20, 30, 255, 200, 100, 50, 255])
    expect(imageDeltaE(a, a)).toEqual({ mean: 0, p95: 0 })
    const b = new Uint8ClampedArray([12, 20, 30, 255, 200, 100, 50, 255])
    const d = imageDeltaE(a, b)
    expect(d.mean).toBeGreaterThan(0)
    expect(d.p95).toBeGreaterThanOrEqual(d.mean)
    expect(() => imageDeltaE(a, new Uint8ClampedArray(4))).toThrow()
  })
})
