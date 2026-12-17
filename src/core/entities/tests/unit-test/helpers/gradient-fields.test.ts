import { describe, it, expect } from "bun:test"
import {
  linearFields,
  nudgeMaskHandle,
  radialFields,
  setLinearField,
  setRadialField
} from "../../../masks/helpers/gradient-fields.helpers"
import type { LinearMask, RadialMask } from "../../../masks/types"

const A = 1.5
const lin = { x0: 0.2, y0: 0.3, x1: 0.2, y1: 0.7 } // straight down, 40 % of the height
const linear = { ...lin, kind: "linear" } as LinearMask
const radial = { kind: "radial", cx: 0.5, cy: 0.5, rx: 0.2, ry: 0.1, angle: 0, feather: 50 } as RadialMask

describe("linear gradient by numbers (SRS-CTL-012, TC-067)", () => {
  it("reads start, direction and length independent of the image aspect", () => {
    const f = linearFields(lin, A)
    expect(f.x).toBeCloseTo(20)
    expect(f.y).toBeCloseTo(30)
    expect(f.angle).toBeCloseTo(90)
    expect(f.length).toBeCloseTo(40)
    expect(linearFields({ x0: 0, y0: 0, x1: 0.2, y1: 0 }, A).length).toBeCloseTo(30) // 0.2 wide × 1.5 = 0.3 heights
  })

  it("turning the angle keeps the length, and round-trips", () => {
    const turned = setLinearField(lin, "angle", 0, A)
    expect(turned.y1).toBeCloseTo(0.3)
    expect(turned.x1).toBeCloseTo(0.2 + 0.4 / A)
    const f = linearFields(turned, A)
    expect(f.angle).toBeCloseTo(0)
    expect(f.length).toBeCloseTo(40)
  })

  it("stretches the length, and moves the whole gradient with x/y (start clamped into the image)", () => {
    expect(linearFields(setLinearField(lin, "length", 80, A), A).length).toBeCloseTo(80)
    const moved = setLinearField(lin, "x", 50, A)
    expect(moved.x0).toBeCloseTo(0.5)
    expect(moved.x1).toBeCloseTo(0.5)
    expect(setLinearField(lin, "y", 500, A).y0).toBe(1)
    expect(setLinearField(lin, "x", NaN, A)).toBe(lin)
  })
})

describe("radial gradient by numbers", () => {
  it("reads and clamps centre and radii in percent", () => {
    expect(radialFields(radial)).toEqual({ x: 50, y: 50, rx: 20, ry: 10 })
    expect(setRadialField("x", 120)).toEqual({ cx: 1 })
    expect(setRadialField("rx", 0)).toEqual({ rx: 0.005 })
    expect(setRadialField("ry", 30)).toEqual({ ry: 0.3 })
    expect(setRadialField("y", NaN)).toEqual({})
  })
})

describe("gizmo handles by keyboard", () => {
  const disp = { width: 1000, height: 500 }
  it("moves points and the centre with the arrow, 10 px with Shift", () => {
    expect(nudgeMaskHandle(linear, "start", "ArrowRight", false, disp)?.x0).toBeCloseTo(0.201)
    expect(nudgeMaskHandle(linear, "end", "ArrowDown", true, disp)?.y1).toBeCloseTo(0.72)
    expect(nudgeMaskHandle(radial, "center", "ArrowLeft", false, disp)?.cx).toBeCloseTo(0.499)
  })

  it("radius handles grow with → / ↓ and shrink with ← / ↑, never below the minimum", () => {
    expect(nudgeMaskHandle(radial, "rx", "ArrowRight", true, disp)?.rx).toBeCloseTo(0.21)
    expect(nudgeMaskHandle(radial, "ry", "ArrowUp", true, disp)?.ry).toBeCloseTo(0.1 - 10 / 500)
    expect(nudgeMaskHandle({ ...radial, rx: 0.005 }, "rx", "ArrowLeft", true, disp)).toEqual({ rx: 0.005 })
  })

  it("ignores other keys and handles that do not belong to the mask", () => {
    expect(nudgeMaskHandle(linear, "start", "a", false, disp)).toBeNull()
    expect(nudgeMaskHandle(linear, "rx", "ArrowLeft", false, disp)).toBeNull()
    expect(nudgeMaskHandle(radial, "start", "ArrowLeft", false, disp)).toBeNull()
  })
})
