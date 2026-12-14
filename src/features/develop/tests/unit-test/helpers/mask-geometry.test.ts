/** Mask gizmo hit tests and pointer → parameter math (PRD L3.5). */
import { describe, it, expect } from "vitest"
import type { LinearMask, RadialMask } from "@/shared/entities/masks"
import {
  hitLinear,
  hitRadial,
  radialAngleFromPointer,
  radialRadiiFromPointer,
  rotateDelta
} from "../../../components/viewer/helpers/mask-geometry.helpers"
import {
  HANDLE_HIT_PX,
  MIN_RADIUS,
  ROTATE_HANDLE_GAP
} from "@/features/develop/components/viewer/constants/mask-geometry.constants"

// A 1000x500 display box: normalized (x, y) -> (x*1000, y*500)
const toDisplay = (p: { x: number; y: number }) => ({ x: p.x * 1000, y: p.y * 500 })
const linear = { x0: 0.2, y0: 0.2, x1: 0.8, y1: 0.8 } as LinearMask
const radial = (angle = 0) => ({ cx: 0.5, cy: 0.5, rx: 0.2, ry: 0.2, angle }) as RadialMask

describe("rotateDelta", () => {
  it("rotates clockwise on screen (+x toward +y) and is inverted by the negative angle", () => {
    const r = rotateDelta({ x: 10, y: 0 }, 90)
    expect(r.x).toBeCloseTo(0)
    expect(r.y).toBeCloseTo(10)
    const back = rotateDelta(r, -90)
    expect(back.x).toBeCloseTo(10)
    expect(back.y).toBeCloseTo(0)
  })
})

describe("hitLinear", () => {
  it("grabs either end within the hit radius, otherwise starts a new gradient", () => {
    expect(hitLinear({ x: 200 + 3, y: 100 - 3 }, linear, toDisplay)).toBe("p0")
    expect(hitLinear({ x: 800, y: 400 + HANDLE_HIT_PX - 1 }, linear, toDisplay)).toBe("p1")
    expect(hitLinear({ x: 500, y: 250 }, linear, toDisplay)).toBe("new")
    expect(hitLinear({ x: 200, y: 100 }, null, toDisplay)).toBe("new")
  })
})

describe("hitRadial", () => {
  // centre (500,250), rx = 0.2*1000 = 200 px, ry = 0.2*500 = 100 px
  const hit = (x: number, y: number, angle = 0) => hitRadial({ x, y }, radial(angle), toDisplay, 1000, 500)

  it("finds the radius handles, the rotate handle, the interior and the outside", () => {
    expect(hit(700, 250)).toBe("rx")
    expect(hit(500, 350)).toBe("ry")
    expect(hit(500, 250 - 100 - ROTATE_HANDLE_GAP)).toBe("rotate")
    expect(hit(520, 260)).toBe("move")
    expect(hit(900, 450)).toBe("new")
    expect(hitRadial({ x: 500, y: 250 }, null, toDisplay, 1000, 500)).toBe("new")
  })

  it("hit-tests in the ellipse's own rotated frame", () => {
    // Rotated 90° clockwise: the rx handle (local +x) now sits below the centre.
    expect(hit(500, 250 + 200, 90)).toBe("rx")
    expect(hit(700, 250, 90)).not.toBe("rx")
  })
})

describe("radialAngleFromPointer", () => {
  it("is 0 when the handle is straight above the centre and grows clockwise", () => {
    const c = { x: 500, y: 250 }
    expect(radialAngleFromPointer({ x: 500, y: 100 }, c)).toBeCloseTo(0)
    expect(radialAngleFromPointer({ x: 700, y: 250 }, c)).toBeCloseTo(90)
    expect(Math.abs(radialAngleFromPointer({ x: 500, y: 400 }, c))).toBeCloseTo(180)
    expect(radialAngleFromPointer({ x: 300, y: 250 }, c)).toBeCloseTo(-90)
  })
})

describe("radialRadiiFromPointer", () => {
  it("converts a display delta to normalized radii per axis, in the un-rotated frame", () => {
    const c = { x: 500, y: 250 }
    const r = radialRadiiFromPointer({ x: 700, y: 300 }, c, 0, 1000, 500)
    expect(r.rx).toBeCloseTo(0.2)
    expect(r.ry).toBeCloseTo(0.1)
    const rot = radialRadiiFromPointer({ x: 500, y: 450 }, c, 90, 1000, 500) // 200px below, ellipse turned 90°
    expect(rot.rx).toBeCloseTo(0.2)
    expect(rot.ry).toBeLessThan(0.01)
  })

  it("never collapses below the minimum radius", () => {
    const r = radialRadiiFromPointer({ x: 500, y: 250 }, { x: 500, y: 250 }, 0, 1000, 500)
    expect([r.rx, r.ry]).toEqual([MIN_RADIUS, MIN_RADIUS])
  })
})
