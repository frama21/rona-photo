import { describe, it, expect } from "vitest"
import { orientedSize, rotateCropRect, nextOrientation } from "../orient"

describe("orientedSize", () => {
  it("keeps dimensions for 0° and 180°", () => {
    expect(orientedSize(400, 300, 0)).toEqual({ width: 400, height: 300 })
    expect(orientedSize(400, 300, 2)).toEqual({ width: 400, height: 300 })
  })
  it("swaps dimensions for 90° and 270°", () => {
    expect(orientedSize(400, 300, 1)).toEqual({ width: 300, height: 400 })
    expect(orientedSize(400, 300, 3)).toEqual({ width: 300, height: 400 })
  })
})

describe("nextOrientation", () => {
  it("wraps clockwise and counter-clockwise", () => {
    expect(nextOrientation(0, 1)).toBe(1)
    expect(nextOrientation(3, 1)).toBe(0)
    expect(nextOrientation(0, -1)).toBe(3)
    expect(nextOrientation(1, -1)).toBe(0)
  })
})

describe("rotateCropRect", () => {
  it("leaves a full-frame rect full", () => {
    const full = { x: 0, y: 0, width: 1, height: 1 }
    expect(rotateCropRect(full, 1)).toEqual({ x: 0, y: 0, width: 1, height: 1 })
    expect(rotateCropRect(full, -1)).toEqual({ x: 0, y: 0, width: 1, height: 1 })
  })

  it("maps a corner rect clockwise (top-left → top-right)", () => {
    // A rect hugging the top-left of the old frame frames content that, after a
    // clockwise turn, sits at the top-right of the new frame.
    const topLeft = { x: 0, y: 0, width: 0.4, height: 0.2 }
    expect(rotateCropRect(topLeft, 1)).toEqual({ x: 0.8, y: 0, width: 0.2, height: 0.4 })
  })

  it("is inverted by the opposite direction", () => {
    const r = { x: 0.1, y: 0.25, width: 0.3, height: 0.5 }
    const back = rotateCropRect(rotateCropRect(r, 1), -1)
    expect(back.x).toBeCloseTo(r.x)
    expect(back.y).toBeCloseTo(r.y)
    expect(back.width).toBeCloseTo(r.width)
    expect(back.height).toBeCloseTo(r.height)
  })
})
