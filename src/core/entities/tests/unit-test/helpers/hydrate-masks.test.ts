/** Defensive hydration of masks from an untrusted `.rona.json` sidecar (SRS-NFR-013/018). */
import { describe, it, expect } from "bun:test"
import { hydrateMasks } from "../../../masks/helpers/hydrate.helpers"
import { MAX_MASKS_PER_IMAGE } from "../../../masks/constants/hydrate.constants"

const makeId = () => "generated-id"

describe("hydrateMasks", () => {
  it("returns an empty array for anything that isn't an array", () => {
    expect(hydrateMasks(null, makeId)).toEqual([])
    expect(hydrateMasks(undefined, makeId)).toEqual([])
    expect(hydrateMasks("masks", makeId)).toEqual([])
    expect(hydrateMasks({ 0: { kind: "linear" } }, makeId)).toEqual([])
  })

  it("drops entries with an unknown or missing kind", () => {
    const out = hydrateMasks([{ kind: "not-a-real-kind" }, {}, { kind: "linear" }], makeId)
    expect(out).toHaveLength(1)
    expect(out[0].kind).toBe("linear")
  })

  it("caps the mask count at MAX_MASKS_PER_IMAGE even when the sidecar declares far more", () => {
    const many = Array.from({ length: 5000 }, () => ({ kind: "linear" }))
    const out = hydrateMasks(many, makeId)
    expect(out).toHaveLength(MAX_MASKS_PER_IMAGE)
  })

  it("coerces non-finite geometry to the per-kind default instead of poisoning render uniforms", () => {
    const out = hydrateMasks(
      [{ kind: "radial", cx: NaN, cy: Infinity, rx: "not a number", angle: -Infinity }],
      makeId
    )
    expect(out).toHaveLength(1)
    const radial = out[0] as { cx: number; cy: number; rx: number; angle: number }
    expect(Number.isFinite(radial.cx)).toBe(true)
    expect(Number.isFinite(radial.cy)).toBe(true)
    expect(Number.isFinite(radial.rx)).toBe(true)
    expect(Number.isFinite(radial.angle)).toBe(true)
  })

  it("bounds a brush mask's stroke count and per-stroke point count when the sidecar declares just over each cap", () => {
    const tinyStroke = { points: [{ x: 0.1, y: 0.2 }] }
    const overStrokeCount = Array.from({ length: 4001 }, () => tinyStroke)
    const one = hydrateMasks([{ kind: "brush", strokes: overStrokeCount }], makeId)
    expect((one[0] as { strokes: unknown[] }).strokes).toHaveLength(4000)

    const overPointCount = { points: Array.from({ length: 50_001 }, () => ({ x: 0.1, y: 0.2 })) }
    const two = hydrateMasks([{ kind: "brush", strokes: [overPointCount] }], makeId)
    expect((two[0] as { strokes: Array<{ points: unknown[] }> }).strokes[0].points).toHaveLength(50_000)
  })

  it("assigns a fresh id when the sidecar's id is missing or empty", () => {
    const out = hydrateMasks([{ kind: "linear", id: "" }], makeId)
    expect(out[0].id).toBe("generated-id")
  })

  it("keeps an AI mask's bitmap reference only when it is a string", () => {
    const out = hydrateMasks(
      [
        { kind: "ai-subject", bitmapRef: "masks/a.png" },
        { kind: "ai-subject", bitmapRef: 7 }
      ],
      makeId
    )
    expect(out.map(m => [m.kind, (m as { bitmapRef: unknown }).bitmapRef])).toEqual([
      ["ai-subject", "masks/a.png"],
      ["ai-subject", null]
    ])
  })

  it("gives a brush stroke without a point list no points", () => {
    const out = hydrateMasks([{ kind: "brush", strokes: [{ points: "not a list", size: 0.2 }] }], makeId)
    expect((out[0] as { strokes: Array<{ points: unknown[]; size: number }> }).strokes).toMatchObject([
      { points: [], size: 0.2 }
    ])
  })

  it("keeps a known combine mode and falls back to new for an unknown one", () => {
    const out = hydrateMasks(
      [
        { kind: "linear", combineMode: "subtract" },
        { kind: "linear", combineMode: "xor" }
      ],
      makeId
    )
    expect(out.map(m => m.combineMode)).toEqual(["subtract", "new"])
  })
})
