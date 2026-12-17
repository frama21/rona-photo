import { describe, it, expect } from "bun:test"
import { cropInPixels, nudgeCropHandle, setCropField } from "../../../components/viewer/helpers/crop-keys.helpers"

const rect = { x: 0.1, y: 0.1, width: 0.5, height: 0.5 }
const disp = { width: 1000, height: 500 }
const source = { width: 6000, height: 4000 }

describe("crop by keyboard (SRS-CTL-011, TC-066)", () => {
  it("moves the focused edge the way the arrow points: grows the east edge on →, shrinks it on ←", () => {
    const grown = nudgeCropHandle("e", rect, "ArrowRight", false, disp, null, 1.5)!
    expect(grown.width).toBeCloseTo(0.5 + 1 / 1000)
    expect(grown.x).toBe(rect.x)
    const shrunk = nudgeCropHandle("e", rect, "ArrowLeft", false, disp, null, 1.5)!
    expect(shrunk.width).toBeCloseTo(0.5 - 1 / 1000)
  })

  it("moves the west edge outward on ←, and a corner on both axes", () => {
    const w = nudgeCropHandle("w", rect, "ArrowLeft", false, disp, null, 1.5)!
    expect(w.x).toBeCloseTo(0.1 - 1 / 1000)
    expect(w.width).toBeCloseTo(0.5 + 1 / 1000)
    const se = nudgeCropHandle("se", rect, "ArrowDown", false, disp, null, 1.5)!
    expect(se.height).toBeCloseTo(0.5 + 1 / 500)
  })

  it("uses a 10 px step with Shift, honours the aspect lock, ignores other keys and stays inside the image", () => {
    const big = nudgeCropHandle("e", rect, "ArrowRight", true, disp, null, 1.5)!
    expect(big.width).toBeCloseTo(0.5 + 10 / 1000)
    const locked = nudgeCropHandle("se", rect, "ArrowRight", true, disp, 1.5, 1.5)!
    expect(locked.width / locked.height).toBeCloseTo(1)
    expect(nudgeCropHandle("e", rect, "a", false, disp, null, 1.5)).toBeNull()
    const edge = nudgeCropHandle(
      "e",
      { x: 0.5, y: 0, width: 0.5, height: 1 },
      "ArrowRight",
      true,
      disp,
      null,
      1.5
    )!
    expect(edge.x + edge.width).toBeLessThanOrEqual(1)
  })
})

describe("crop by numbers (SRS-CTL-011)", () => {
  it("reports the rect in source pixels", () => {
    expect(cropInPixels(rect, source)).toEqual({ x: 600, y: 400, width: 3000, height: 2000 })
  })

  it("sets position and size in pixels, clamped into the frame", () => {
    expect(setCropField(rect, "x", 1200, source, null).x).toBeCloseTo(0.2)
    expect(setCropField(rect, "y", 99999, source, null).y).toBeCloseTo(0.5) // pushed back so it still fits
    const w = setCropField(rect, "width", 1500, source, null)
    expect(w.width).toBeCloseTo(0.25)
    expect(w.height).toBe(0.5)
  })

  it("keeps the aspect when it is locked, and never exceeds the image", () => {
    const locked = setCropField(rect, "width", 1500, source, 3 / 2)
    expect(locked.width * source.width).toBeCloseTo(1500)
    expect((locked.width * source.width) / (locked.height * source.height)).toBeCloseTo(1.5)
    const huge = setCropField(rect, "width", 60000, source, 3 / 2)
    expect(huge.width).toBeLessThanOrEqual(1)
    expect(huge.height).toBeLessThanOrEqual(1)
    expect(setCropField(rect, "x", NaN, source, null)).toBe(rect)
  })

  it("derives the width from a typed height when the aspect is locked", () => {
    const locked = setCropField(rect, "height", 1000, source, 3 / 2)
    expect(locked.height * source.height).toBeCloseTo(1000)
    expect((locked.width * source.width) / (locked.height * source.height)).toBeCloseTo(1.5)
  })
})
