import { describe, it, expect } from "vitest"
import { computeHistogram } from "../histogram"

/** Builds an ImageData-like object (computeHistogram only reads data/length). */
function image(fill: (i: number) => [number, number, number, number], count = 64): ImageData {
  const data = new Uint8ClampedArray(count * 4)
  for (let i = 0; i < count; i++) {
    const [r, g, b, a] = fill(i)
    data[i * 4] = r
    data[i * 4 + 1] = g
    data[i * 4 + 2] = b
    data[i * 4 + 3] = a
  }
  return { data, width: 8, height: 8, colorSpace: "srgb" } as ImageData
}

describe("computeHistogram", () => {
  it("bins opaque pixels by channel", () => {
    const h = computeHistogram(image(() => [200, 100, 50, 255]))
    expect(h.r[200]).toBe(64)
    expect(h.g[100]).toBe(64)
    expect(h.b[50]).toBe(64)
    // luma = 0.2126*200 + 0.7152*100 + 0.0722*50 ≈ 118
    expect(h.luma[118]).toBe(64)
  })

  it("ignores transparent pixels — areas outside the frame are not the photo", () => {
    // Half the pixels are transparent black (rotation/keystone padding)
    const h = computeHistogram(image(i => (i < 32 ? [0, 0, 0, 0] : [128, 128, 128, 255])))
    expect(h.r[0]).toBe(0)
    expect(h.r[128]).toBe(32)
    // Transparent padding must not be mistaken for crushed blacks
    expect(h.clippedShadows).toBe(false)
  })

  it("still detects real clipping on opaque pixels", () => {
    expect(computeHistogram(image(() => [0, 0, 0, 255])).clippedShadows).toBe(true)
    expect(computeHistogram(image(() => [255, 255, 255, 255])).clippedHighlights).toBe(true)
  })

  it("reports a positive normalization max even for flat images", () => {
    expect(computeHistogram(image(() => [10, 10, 10, 255])).maxCount).toBeGreaterThan(0)
  })
})
