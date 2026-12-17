import { describe, it, expect } from "bun:test"
import { detectHorizonAngle } from "../../../helpers"

/**
 * Builds a synthetic two-tone "horizon" image tilted by `angleDeg` (positive =
 * visually counter-clockwise). The boundary is anti-aliased over ~3px so Sobel
 * orientations are accurate rather than staircase artifacts.
 */
function tiltedHorizon(angleDeg: number, w = 200, h = 200): ImageData {
  const data = new Uint8ClampedArray(w * h * 4)
  const rad = (angleDeg * Math.PI) / 180
  const nx = Math.sin(rad)
  const ny = Math.cos(rad)
  const cx = (w - 1) / 2
  const cy = (h - 1) / 2
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Signed distance to the horizon line through the image center.
      const d = (x - cx) * nx + (y - cy) * ny
      const t = Math.min(1, Math.max(0, (d + 1.5) / 3))
      const v = Math.round(200 * (1 - t) + 50 * t) // sky above, ground below
      const i = (y * w + x) * 4
      data[i] = v
      data[i + 1] = v
      data[i + 2] = v
      data[i + 3] = 255
    }
  }
  return { data, width: w, height: h, colorSpace: "srgb" } as ImageData
}

function flatImage(w = 64, h = 64): ImageData {
  const data = new Uint8ClampedArray(w * h * 4)
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 128
    data[i + 1] = 128
    data[i + 2] = 128
    data[i + 3] = 255
  }
  return { data, width: w, height: h, colorSpace: "srgb" } as ImageData
}

describe("detectHorizonAngle", () => {
  it.each([3, -7, 0])("detects a %s degree horizon within 0.8 degrees", deg => {
    const { angle, confidence } = detectHorizonAngle(tiltedHorizon(deg))
    expect(Math.abs(angle - deg)).toBeLessThanOrEqual(0.8)
    expect(confidence).toBeGreaterThan(0.2)
  })

  it.each([3, -7])("detects a %s degree horizon with a dark sky above a bright ground too", deg => {
    const image = tiltedHorizon(deg)
    for (let i = 0; i < image.data.length; i += 4)
      image.data[i] = image.data[i + 1] = image.data[i + 2] = 250 - image.data[i]!
    const { angle, confidence } = detectHorizonAngle(image)
    expect(Math.abs(angle - deg)).toBeLessThanOrEqual(0.8)
    expect(confidence).toBeGreaterThan(0.2)
  })

  it("returns zero confidence for a flat image", () => {
    const { angle, confidence } = detectHorizonAngle(flatImage())
    expect(angle).toBe(0)
    expect(confidence).toBe(0)
  })

  it("handles degenerate tiny images", () => {
    const { angle, confidence } = detectHorizonAngle(flatImage(2, 2))
    expect(angle).toBe(0)
    expect(confidence).toBe(0)
  })
})
