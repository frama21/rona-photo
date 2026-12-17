import { describe, it, expect } from "bun:test"
import { computeAutoEnhance, estimateAutoWB, estimateChromaticAberration } from "../../../helpers"

/**
 * A vertical high-contrast edge on the right half (so the radial direction is
 * ~outward there); each channel steps 20→240 at its own column, letting us shift
 * one channel "outward" (larger x = larger radius) to fake lateral CA.
 */
function edgeImage(rEdge: number, gEdge: number, bEdge: number): ImageData {
  const w = 96
  const h = 96
  const data = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      data[i] = x >= rEdge ? 240 : 20
      data[i + 1] = x >= gEdge ? 240 : 20
      data[i + 2] = x >= bEdge ? 240 : 20
      data[i + 3] = 255
    }
  }
  return { data, width: w, height: h, colorSpace: "srgb" } as ImageData
}

/** Builds a fake ImageData-like object (only .data/.width/.height are read). */
function fakeImage(fill: (i: number) => [number, number, number]): ImageData {
  const w = 64
  const h = 64
  const data = new Uint8ClampedArray(w * h * 4)
  for (let i = 0; i < w * h; i++) {
    const [r, g, b] = fill(i)
    data[i * 4] = r
    data[i * 4 + 1] = g
    data[i * 4 + 2] = b
    data[i * 4 + 3] = 255
  }
  return { data, width: w, height: h, colorSpace: "srgb" } as ImageData
}

describe("computeAutoEnhance", () => {
  it("raises exposure for dark images", () => {
    const dark = fakeImage(() => [30, 30, 30])
    const result = computeAutoEnhance(dark)
    expect(result.exposure ?? 0).toBeGreaterThan(0)
  })

  it("lowers exposure for bright images", () => {
    const bright = fakeImage(() => [235, 235, 235])
    const result = computeAutoEnhance(bright)
    expect(result.exposure ?? 0).toBeLessThan(0)
  })

  it("reads a fully white image from the last luminance bucket", () => {
    const result = computeAutoEnhance(fakeImage(() => [255, 255, 255]))
    expect(result.exposure).toBe(-0.69) // median 1.0: log2(0.45) * 0.6
    expect(result.whites).toBe(-2) // p99 1.0: (0.97 - 1) * 60
    expect(result.highlights ?? 0).toBeLessThanOrEqual(-15)
  })

  it("keeps adjustments within slider ranges", () => {
    const noisy = fakeImage(i => [i % 255, (i * 7) % 255, (i * 13) % 255])
    const r = computeAutoEnhance(noisy)
    expect(r.exposure).toBeGreaterThanOrEqual(-1.5)
    expect(r.exposure).toBeLessThanOrEqual(1.5)
    expect(r.contrast).toBeGreaterThanOrEqual(-10)
    expect(r.contrast).toBeLessThanOrEqual(35)
    expect(r.temp).toBeGreaterThanOrEqual(2500)
    expect(r.temp).toBeLessThanOrEqual(20000)
  })
})

describe("estimateAutoWB", () => {
  it("returns neutral-ish temp for gray images", () => {
    const gray = fakeImage(() => [128, 128, 128])
    const { temp, tint } = estimateAutoWB(gray)
    expect(temp).toBeGreaterThan(4500)
    expect(temp).toBeLessThan(7000)
    expect(Math.abs(tint)).toBeLessThan(10)
  })

  it("suggests cooling for warm-cast images", () => {
    const warm = fakeImage(() => [200, 140, 80])
    const { temp } = estimateAutoWB(warm)
    expect(temp).toBeLessThan(5500)
  })
})

describe("estimateChromaticAberration", () => {
  it("returns a positive (correcting) caRed when red is shifted outward", () => {
    const { caRed, caBlue } = estimateChromaticAberration(edgeImage(76, 72, 72))
    expect(caRed).toBeGreaterThan(0)
    expect(caRed).toBeLessThanOrEqual(60)
    expect(Math.abs(caBlue)).toBeLessThanOrEqual(4) // blue is aligned
  })

  it("isolates the blue channel when blue is shifted outward", () => {
    const { caRed, caBlue } = estimateChromaticAberration(edgeImage(72, 72, 76))
    expect(caBlue).toBeGreaterThan(0)
    expect(caBlue).toBeLessThanOrEqual(60)
    expect(Math.abs(caRed)).toBeLessThanOrEqual(4)
  })

  it("returns ~0 for perfectly aligned channels", () => {
    const { caRed, caBlue } = estimateChromaticAberration(edgeImage(72, 72, 72))
    expect(Math.abs(caRed)).toBeLessThanOrEqual(2)
    expect(Math.abs(caBlue)).toBeLessThanOrEqual(2)
  })
})
