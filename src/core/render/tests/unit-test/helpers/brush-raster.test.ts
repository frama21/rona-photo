import { describe, it, expect, afterEach } from "bun:test"
import { unstubAllGlobals } from "@/test/globals"
import type { BrushStroke } from "../../../../entities/masks/types/masks.types"
import { compositeStrokePatch, rasterizeStrokeCoverage } from "../../../helpers/brush-raster.helpers"
import { rasterizeBrushMask } from "../../../helpers/brush-raster.helpers"
import { createMask } from "../../../../entities/masks/services/factory.service"
import type { BrushMask } from "../../../../entities/masks/types/masks.types"
import { FakeCanvas, stubCanvas } from "../../../../../test/render-fake-canvas"

const WIDTH = 1024
const HEIGHT = 683

function straightStroke(overrides: Partial<BrushStroke> = {}): BrushStroke {
  return {
    points: [
      { x: 0.2, y: 0.5 },
      { x: 0.8, y: 0.5 }
    ],
    size: 0.2,
    feather: 50,
    flow: 100,
    erase: false,
    ...overrides
  }
}

function maxCoverage(data: Float32Array): number {
  let max = 0
  for (const v of data) max = Math.max(max, v)
  return max
}

describe("rasterizeStrokeCoverage", () => {
  it("never exceeds peak coverage where dabs overlap along a straight drag", () => {
    const stroke = straightStroke({ flow: 40 })
    const patch = rasterizeStrokeCoverage(stroke, WIDTH, HEIGHT)
    expect(patch).not.toBeNull()
    const peak = Math.max(0.4, 0.05)
    // Regression guard: additive compositing would let dense, overlapping
    // dabs along the path exceed a single dab's own peak.
    expect(maxCoverage(patch!.data)).toBeLessThanOrEqual(peak + 1e-6)
  })

  it("doubling back over the same path within one stroke does not add coverage", () => {
    const outAndBack: BrushStroke = {
      points: [
        { x: 0.2, y: 0.5 },
        { x: 0.8, y: 0.5 },
        { x: 0.2, y: 0.5 }
      ],
      size: 0.2,
      feather: 20,
      flow: 30,
      erase: false
    }
    const patch = rasterizeStrokeCoverage(outAndBack, WIDTH, HEIGHT)
    expect(patch).not.toBeNull()
    expect(maxCoverage(patch!.data)).toBeLessThanOrEqual(Math.max(0.3, 0.05) + 1e-6)
  })

  it("90%→10% edge transition scales with Feather instead of staying ~constant", () => {
    const widths: number[] = []
    for (const feather of [10, 50, 90]) {
      const patch = rasterizeStrokeCoverage(straightStroke({ feather }), WIDTH, HEIGHT)!
      const midX = Math.round(0.5 * WIDTH) - patch.x0
      const centerY = Math.round(0.5 * HEIGHT) - patch.y0
      let y90 = -1
      let y10 = -1
      for (let dy = 0; centerY + dy < patch.h; dy++) {
        const v = patch.data[(centerY + dy) * patch.w + midX]
        if (y90 < 0 && v <= 0.9) y90 = dy
        if (y10 < 0 && v <= 0.1) {
          y10 = dy
          break
        }
      }
      expect(y90).toBeGreaterThanOrEqual(0)
      expect(y10).toBeGreaterThan(y90)
      widths.push(y10 - y90)
    }
    // Each step up in Feather should visibly widen the transition — the bug
    // this guards against made these three numbers nearly identical.
    expect(widths[1]).toBeGreaterThan(widths[0] * 1.5)
    expect(widths[2]).toBeGreaterThan(widths[1] * 1.3)
  })

  it("returns null for a stroke with no points", () => {
    expect(
      rasterizeStrokeCoverage({ points: [], size: 0.1, feather: 0, flow: 100, erase: false }, WIDTH, HEIGHT)
    ).toBeNull()
  })
})

describe("compositeStrokePatch", () => {
  it("still alpha-accumulates separate low-flow strokes (Flow's build-up contract)", () => {
    const width = 64
    const height = 64
    const master = new Float32Array(width * height)
    const dab = (): BrushStroke => ({
      points: [{ x: 0.5, y: 0.5 }],
      size: 0.3,
      feather: 0,
      flow: 20,
      erase: false
    })
    for (let i = 0; i < 3; i++) {
      const patch = rasterizeStrokeCoverage(dab(), width, height)!
      compositeStrokePatch(master, width, patch, false)
    }
    // 3 separate 20%-flow passes over the same spot: 1-(1-0.2)^3 = 0.488
    expect(master[32 * width + 32]).toBeCloseTo(0.488, 1)
  })

  it("erase removes coverage multiplicatively and respects its own feather", () => {
    const width = 64
    const height = 64
    const master = new Float32Array(width * height).fill(1)
    const eraseStroke: BrushStroke = {
      points: [{ x: 0.5, y: 0.5 }],
      size: 0.5,
      feather: 60,
      flow: 100,
      erase: true
    }
    const patch = rasterizeStrokeCoverage(eraseStroke, width, height)!
    compositeStrokePatch(master, width, patch, true)
    expect(master[32 * width + 32]).toBeLessThan(0.05) // core: fully erased
    expect(master[32 * width + 44]).toBeGreaterThan(0) // soft edge (12px out): only partially erased
    expect(master[32 * width + 44]).toBeLessThan(1)
  })
})

describe("rasterizeBrushMask", () => {
  afterEach(() => unstubAllGlobals())

  it("bakes the strokes into opaque grey coverage, erase strokes included", () => {
    stubCanvas()
    const dab = (x: number, erase = false): BrushStroke => ({
      points: [{ x, y: 0.5 }],
      size: 0.2,
      feather: 0,
      flow: 100,
      erase
    })
    const mask = {
      ...createMask("brush", [], "b"),
      strokes: [dab(0.25), dab(0.75), dab(0.75, true), { ...dab(0.5), points: [] }]
    } as BrushMask
    const out = rasterizeBrushMask(mask, 100, 100) as unknown as FakeCanvas
    expect(out.at(25, 50)).toEqual([255, 255, 255, 255])
    expect(out.at(75, 50)[0]).toBeLessThan(20) // erased
    expect(out.at(50, 50)).toEqual([0, 0, 0, 255])
  })
})
