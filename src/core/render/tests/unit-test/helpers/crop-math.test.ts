import { describe, it, expect } from "bun:test"
import {
  aspectValue,
  centeredCropRect,
  clampCropRect,
  cropGuideLines,
  croppedDimensions,
  rotateCropRect90
} from "../../../helpers/crop-math.helpers"
import { createDefaultEditSettings } from "../../../../entities/edit-settings/helpers/defaults.helpers"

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
  it("swaps dimensions for a 90/270 quarter-turn", () => {
    const s = createDefaultEditSettings()
    s.geometry.rotate90 = 90
    expect(croppedDimensions(4000, 3000, s, true)).toEqual({ width: 3000, height: 4000 })
    s.geometry.rotate90 = 270
    expect(croppedDimensions(4000, 3000, s, true)).toEqual({ width: 3000, height: 4000 })
  })
  it("keeps dimensions unswapped for a 180 turn", () => {
    const s = createDefaultEditSettings()
    s.geometry.rotate90 = 180
    expect(croppedDimensions(4000, 3000, s, true)).toEqual({ width: 4000, height: 3000 })
  })
  it("combines a quarter-turn with a crop rect", () => {
    const s = createDefaultEditSettings()
    s.geometry.rotate90 = 90
    s.crop.enabled = true
    s.crop.rect = { x: 0, y: 0, width: 0.5, height: 1 }
    // The effective (turned) frame is 3000x4000; the crop takes half its width.
    expect(croppedDimensions(4000, 3000, s, true)).toEqual({ width: 1500, height: 4000 })
  })
})

describe("rotateCropRect90", () => {
  it("rotates a full-frame rect onto itself", () => {
    const full = { x: 0, y: 0, width: 1, height: 1 }
    expect(rotateCropRect90(full, 1)).toEqual({ x: 0, y: 0, width: 1, height: 1 })
    expect(rotateCropRect90(full, -1)).toEqual({ x: 0, y: 0, width: 1, height: 1 })
  })

  it("rotates the top-left quadrant to the top-right for a clockwise turn", () => {
    const topLeft = { x: 0, y: 0, width: 0.5, height: 0.5 }
    expect(rotateCropRect90(topLeft, 1)).toEqual({ x: 0.5, y: 0, width: 0.5, height: 0.5 })
  })

  it("rotates the top-left quadrant to the bottom-left for a counter-clockwise turn", () => {
    const topLeft = { x: 0, y: 0, width: 0.5, height: 0.5 }
    expect(rotateCropRect90(topLeft, -1)).toEqual({ x: 0, y: 0.5, width: 0.5, height: 0.5 })
  })

  it("returns to the start after four clockwise turns", () => {
    let r = { x: 0.1, y: 0.2, width: 0.3, height: 0.4 }
    for (let i = 0; i < 4; i++) r = rotateCropRect90(r, 1)
    expect(r.x).toBeCloseTo(0.1)
    expect(r.y).toBeCloseTo(0.2)
    expect(r.width).toBeCloseTo(0.3)
    expect(r.height).toBeCloseTo(0.4)
  })

  it("left undoes right (and vice versa)", () => {
    const r = { x: 0.1, y: 0.2, width: 0.3, height: 0.15 }
    const roundTrip = rotateCropRect90(rotateCropRect90(r, 1), -1)
    expect(roundTrip.x).toBeCloseTo(r.x)
    expect(roundTrip.y).toBeCloseTo(r.y)
    expect(roundTrip.width).toBeCloseTo(r.width)
    expect(roundTrip.height).toBeCloseTo(r.height)
  })
})

describe("cropGuideLines", () => {
  it("covers every guide the PRD lists", () => {
    for (const value of ["thirds", "golden", "diagonal", "triangle", "grid", "center"] as const) {
      const guide = { value }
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
