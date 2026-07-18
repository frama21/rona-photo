import { describe, it, expect } from "vitest"
import {
  CROP_GUIDES,
  aspectValue,
  clampCropRect,
  centeredCropRect,
  cropGuideLines,
  croppedDimensions
} from "../crop-math"
import { createDefaultEditSettings } from "@entities/adjustment"

describe("aspectValue", () => {
  it("returns null for free", () => {
    expect(aspectValue("free", [1, 1], 1.5)).toBeNull()
  })
  it("returns image aspect for original", () => {
    expect(aspectValue("original", [1, 1], 1.5)).toBe(1.5)
  })
  it("parses ratio presets", () => {
    expect(aspectValue("16:9", [1, 1], 1)).toBeCloseTo(16 / 9)
    expect(aspectValue("4:5", [1, 1], 1)).toBeCloseTo(0.8)
  })
  it("uses custom ratio and guards divide-by-zero", () => {
    expect(aspectValue("custom", [3, 2], 1)).toBeCloseTo(1.5)
    expect(aspectValue("custom", [3, 0], 1)).toBeNull()
  })
})

describe("clampCropRect", () => {
  it("keeps rect inside unit bounds", () => {
    const r = clampCropRect({ x: 0.9, y: -0.5, width: 0.5, height: 2 })
    expect(r.x + r.width).toBeLessThanOrEqual(1)
    expect(r.y).toBeGreaterThanOrEqual(0)
    expect(r.height).toBeLessThanOrEqual(1)
  })
})

describe("centeredCropRect", () => {
  it("letterboxes wider targets", () => {
    const r = centeredCropRect(2, 1) // target 2:1 inside square image
    expect(r.width).toBe(1)
    expect(r.height).toBeCloseTo(0.5)
    expect(r.y).toBeCloseTo(0.25)
  })
  it("pillarboxes taller targets", () => {
    const r = centeredCropRect(0.5, 1.5)
    expect(r.height).toBe(1)
    expect(r.width).toBeCloseTo(0.5 / 1.5)
  })
})

describe("croppedDimensions", () => {
  it("returns source size when crop disabled", () => {
    const s = createDefaultEditSettings()
    expect(croppedDimensions(4000, 3000, s, true)).toEqual({ width: 4000, height: 3000 })
  })
  it("applies the crop rect", () => {
    const s = createDefaultEditSettings()
    s.crop.enabled = true
    s.crop.rect = { x: 0.25, y: 0.25, width: 0.5, height: 0.5 }
    expect(croppedDimensions(4000, 3000, s, true)).toEqual({ width: 2000, height: 1500 })
    expect(croppedDimensions(4000, 3000, s, false)).toEqual({ width: 4000, height: 3000 })
  })
})

describe("cropGuideLines", () => {
  it("covers every guide the PRD lists", () => {
    for (const guide of CROP_GUIDES) {
      expect(cropGuideLines(guide.value, 400, 300).length).toBeGreaterThan(0)
    }
  })

  it("draws thirds at 1/3 and 2/3 on both axes", () => {
    const lines = cropGuideLines("thirds", 300, 300)
    expect(lines).toHaveLength(4)
    expect(lines.map(l => l.x1)).toEqual([100, 200, 0, 0])
    expect(lines.map(l => l.y1)).toEqual([0, 0, 100, 200])
  })

  it("places golden-ratio lines nearer the center than thirds", () => {
    const [golden] = cropGuideLines("golden", 300, 300)
    const [thirds] = cropGuideLines("thirds", 300, 300)
    expect(golden.x1).toBeGreaterThan(thirds.x1) // 0.382 vs 0.333 of the width
    expect(golden.x1).toBeCloseTo(114.59, 1) // 300 / φ²
  })

  it("keeps diagonal guides at a true 45° regardless of rect shape", () => {
    for (const [w, h] of [
      [400, 300],
      [300, 400]
    ]) {
      for (const line of cropGuideLines("diagonal", w, h)) {
        expect(Math.abs(line.x2 - line.x1)).toBeCloseTo(Math.abs(line.y2 - line.y1), 6)
      }
    }
  })

  it("drops the triangle guide perpendicular onto the main diagonal", () => {
    const [diagonal, spur] = cropGuideLines("triangle", 400, 300)
    const d = { x: diagonal.x2 - diagonal.x1, y: diagonal.y2 - diagonal.y1 }
    const s = { x: spur.x2 - spur.x1, y: spur.y2 - spur.y1 }
    expect(d.x * s.x + d.y * s.y).toBeCloseTo(0, 6) // perpendicular ⇒ zero dot product
  })

  it("puts the center cross exactly in the middle", () => {
    expect(cropGuideLines("center", 400, 300)).toEqual([
      { x1: 200, y1: 0, x2: 200, y2: 300 },
      { x1: 0, y1: 150, x2: 400, y2: 150 }
    ])
  })

  it("returns nothing for a degenerate rect", () => {
    expect(cropGuideLines("thirds", 0, 300)).toEqual([])
  })
})
