/** Crop drag geometry (PRD L3.7): move, free resize, aspect-locked resize, clamps, minimum size. */
import { describe, it, expect } from "bun:test"
import { applyDrag } from "../../../components/viewer/helpers/crop-drag.helpers"
import { MIN_SIZE } from "@/features/develop/components/viewer/constants/crop-drag.constants"
import type { CropRect } from "@/features/develop/components/viewer/types/crop-drag.types"

const full: CropRect = { x: 0, y: 0, width: 1, height: 1 }
const mid: CropRect = { x: 0.2, y: 0.2, width: 0.5, height: 0.5 }
const IMG = 1.5 // 3:2 image

describe("move", () => {
  it("translates the rect and keeps its size", () => {
    const r = applyDrag("move", mid, 0.1, -0.1, null, IMG)
    expect(r.x).toBeCloseTo(0.3)
    expect(r.y).toBeCloseTo(0.1)
    expect([r.width, r.height]).toEqual([0.5, 0.5])
  })

  it("never leaves the frame", () => {
    const r = applyDrag("move", mid, 5, 5, null, IMG)
    expect(r.x + r.width).toBeLessThanOrEqual(1 + 1e-9)
    expect(r.y + r.height).toBeLessThanOrEqual(1 + 1e-9)
    const l = applyDrag("move", mid, -5, -5, null, IMG)
    expect(l.x).toBeGreaterThanOrEqual(0)
    expect(l.y).toBeGreaterThanOrEqual(0)
  })
})

describe("free resize", () => {
  it("moves only the dragged edges and anchors the opposite side", () => {
    const r = applyDrag("se", mid, 0.1, 0.05, null, IMG)
    expect(r.x).toBeCloseTo(0.2)
    expect(r.y).toBeCloseTo(0.2)
    expect(r.width).toBeCloseTo(0.6)
    expect(r.height).toBeCloseTo(0.55)
    const w = applyDrag("w", mid, 0.1, 0.3, null, IMG)
    expect(w.x).toBeCloseTo(0.3)
    expect(w.height).toBeCloseTo(0.5)
  })

  it("clamps to the frame and to the minimum size", () => {
    const grow = applyDrag("se", full, 0.5, 0.5, null, IMG)
    expect(grow).toEqual(full)
    const crush = applyDrag("e", mid, -5, 0, null, IMG)
    expect(crush.width).toBeGreaterThanOrEqual(MIN_SIZE - 1e-9)
    const crushNW = applyDrag("nw", mid, 5, 5, null, IMG)
    expect(crushNW.width).toBeGreaterThanOrEqual(MIN_SIZE - 1e-9)
  })
})

describe("aspect-locked resize", () => {
  const ratioOf = (r: CropRect) => (r.width * IMG) / r.height // display aspect of the rect

  it("a corner drag keeps the locked ratio (width leads)", () => {
    const r = applyDrag("se", mid, 0.1, 0.3, 1, IMG) // 1:1 lock
    expect(ratioOf(r)).toBeCloseTo(1, 5)
    expect(r.x).toBeCloseTo(0.2)
    expect(r.y).toBeCloseTo(0.2)
  })

  it("re-fits when the locked ratio would run out of the frame", () => {
    const r = applyDrag("se", { x: 0.1, y: 0.6, width: 0.3, height: 0.3 }, 0.6, 0.6, 1, IMG)
    expect(r.y + r.height).toBeLessThanOrEqual(1 + 1e-9)
    expect(ratioOf(r)).toBeCloseTo(1, 5)
  })

  it("an edge drag derives the other axis and stays centred on it", () => {
    const r = applyDrag("e", mid, 0.1, 0, 1, IMG)
    expect(ratioOf(r)).toBeCloseTo(1, 5)
    expect(r.y + r.height / 2).toBeCloseTo(0.45, 5)
    const n = applyDrag("n", mid, 0, -0.1, 1, IMG)
    expect(ratioOf(n)).toBeCloseTo(1, 5)
    expect(n.x + n.width / 2).toBeCloseTo(0.45, 5)
  })

  it("keeps the opposite corner anchored when dragging a north-west corner", () => {
    const r = applyDrag("nw", mid, 0.1, 0.1, 1, IMG)
    expect(r.x + r.width).toBeCloseTo(0.7, 5)
    expect(r.y + r.height).toBeCloseTo(0.7, 5)
  })

  it("a horizontal edge stretched past the frame width re-fits to the full width, keeping the ratio", () => {
    // 2:1 lock on a 3:2 photo: a 0.9-high rect would need a 1.2-wide frame.
    const start: CropRect = { x: 0.1, y: 0.4, width: 0.5, height: 0.5 }
    const up = applyDrag("n", start, 0, -0.4, 2, IMG)
    expect(up.width).toBeCloseTo(1, 5)
    expect(ratioOf(up)).toBeCloseTo(2, 5)
    expect(up.y + up.height).toBeCloseTo(0.9, 5) // the south edge stays
    const down = applyDrag("s", { ...start, y: 0.05 }, 0, 0.4, 2, IMG)
    expect(down.width).toBeCloseTo(1, 5)
    expect(down.y).toBeCloseTo(0.05, 5) // the north edge stays
  })

  it("a vertical edge stretched past the frame height re-fits to the full height, keeping the ratio", () => {
    // 1:1 lock on a 3:2 photo: a 0.8-wide rect would need a 1.2-high frame.
    const start: CropRect = { x: 0.1, y: 0, width: 0.5, height: 0.5 }
    const east = applyDrag("e", start, 0.3, 0, 1, IMG)
    expect(east.height).toBeCloseTo(1, 5)
    expect(ratioOf(east)).toBeCloseTo(1, 5)
    expect(east.x).toBeCloseTo(0.1, 5) // the west edge stays
    const west = applyDrag("w", { ...start, x: 0.5 }, -0.4, 0, 1, IMG)
    expect(west.height).toBeCloseTo(1, 5)
    expect(west.x + west.width).toBeCloseTo(1, 5) // the east edge stays
  })
})
