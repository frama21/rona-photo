/** Curve editor point edits (ADR-0052): points stay in order and inside the graph; end points stay. */
import { describe, it, expect } from "vitest"
import type { CurvePoint } from "@/shared/entities/edit-settings"
import { createDefaultToneCurve } from "@/shared/entities/edit-settings"
import {
  addPoint,
  movePoint,
  regionAt,
  removePoint
} from "@/features/develop/components/edit-panel/helpers/tone-curve-editor.helpers"

const line: CurvePoint[] = [
  [0, 0],
  [0.5, 0.5],
  [1, 1]
]

describe("tone curve editor helpers", () => {
  it("moves a point only between its neighbours and inside the graph", () => {
    expect(movePoint(line, 1, 2, -1)[1]).toEqual([0.99, 0])
    expect(movePoint(line, 0, 0.8, 0.2)[0]).toEqual([0.49, 0.2])
    expect(line[1]).toEqual([0.5, 0.5]) // the input is not mutated
  })

  it("adds between end points, not on a neighbour or past the limit", () => {
    expect(addPoint(line, 0.25, 0.4)).toEqual({
      points: [
        [0, 0],
        [0.25, 0.4],
        [0.5, 0.5],
        [1, 1]
      ],
      index: 1
    })
    expect(addPoint(line, 0.505, 0.4)).toBeNull()
    const full = Array.from({ length: 16 }, (_, i) => [i / 15, i / 15] as CurvePoint)
    expect(addPoint(full, 0.03, 0.03)).toBeNull()
  })

  it("removes middle points only", () => {
    expect(removePoint(line, 1)).toEqual([
      [0, 0],
      [1, 1]
    ])
    expect(removePoint(line, 0)).toBeNull()
    expect(removePoint(line, 2)).toBeNull()
  })

  it("finds the parametric region from the splits", () => {
    const c = createDefaultToneCurve()
    expect([0.1, 0.3, 0.6, 0.9].map(x => regionAt(c, x))).toEqual(["shadows", "darks", "lights", "highlights"])
  })
})
