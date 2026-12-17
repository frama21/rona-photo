import { describe, it, expect } from "bun:test"
import { COLOR_PARAMS, LIGHT_PARAMS } from "../../../../entities/edit-settings/constants/defaults.constants"
import type { EditSettings, ParamMeta } from "../../../../entities/edit-settings/types"
import { blendAutoEnhance, decodeAutoEnhanceCNNOutput } from "../../../helpers/auto-enhance-cnn.helpers"

const PARAM_META: Record<string, ParamMeta> = { ...LIGHT_PARAMS, ...COLOR_PARAMS }
const PARAM_ORDER = [
  "exposure",
  "contrast",
  "highlights",
  "shadows",
  "whites",
  "blacks",
  "vibrance",
  "saturation",
  "temp",
  "tint"
] as const

describe("decodeAutoEnhanceCNNOutput", () => {
  it("maps an all-zero vector to each field's neutral value", () => {
    const r = decodeAutoEnhanceCNNOutput(new Array(10).fill(0))
    expect(r.exposure).toBeCloseTo(0)
    expect(r.contrast).toBeCloseTo(0)
    expect(r.highlights).toBeCloseTo(0)
    expect(r.shadows).toBeCloseTo(0)
    expect(r.whites).toBeCloseTo(0)
    expect(r.blacks).toBeCloseTo(0)
    expect(r.vibrance).toBeCloseTo(0)
    expect(r.saturation).toBeCloseTo(0)
    expect(r.temp).toBeCloseTo(5500)
    expect(r.tint).toBeCloseTo(0)
  })

  it("maps +1 to the top of each field's trained range", () => {
    const r = decodeAutoEnhanceCNNOutput(new Array(10).fill(1))
    expect(r.exposure).toBeCloseTo(3)
    expect(r.contrast).toBeCloseTo(100)
    expect(r.highlights).toBeCloseTo(100)
    expect(r.temp).toBeCloseTo(20000)
    expect(r.tint).toBeCloseTo(100)
  })

  it("maps -1 to the bottom of each field's trained range", () => {
    const r = decodeAutoEnhanceCNNOutput(new Array(10).fill(-1))
    expect(r.exposure).toBeCloseTo(-3)
    expect(r.contrast).toBeCloseTo(-100)
    expect(r.temp).toBeCloseTo(2500)
    expect(r.tint).toBeCloseTo(-100)
  })

  it("clamps out-of-range raw values before scaling, matching the ±1 boundary", () => {
    const atBound = decodeAutoEnhanceCNNOutput(new Array(10).fill(1))
    const beyond = decodeAutoEnhanceCNNOutput(new Array(10).fill(5))
    expect(beyond).toEqual(atBound)

    const atLowerBound = decodeAutoEnhanceCNNOutput(new Array(10).fill(-1))
    const belowBound = decodeAutoEnhanceCNNOutput(new Array(10).fill(-7))
    expect(belowBound).toEqual(atLowerBound)
  })

  it("drops non-finite elements instead of propagating NaN/Infinity into app state", () => {
    const raw = [NaN, Infinity, -Infinity, 0.2, 0.1, -0.1, 0, 0, 0, 0]
    const r = decodeAutoEnhanceCNNOutput(raw)
    expect(r.exposure).toBeUndefined()
    expect(r.contrast).toBeUndefined()
    expect(r.highlights).toBeUndefined()
    expect(r.shadows).toBeCloseTo(0.2 * 100)
    for (const v of Object.values(r)) {
      expect(Number.isFinite(v)).toBe(true)
    }
  })

  it("keeps every field within its real slider range across random inputs", () => {
    for (let trial = 0; trial < 50; trial++) {
      const raw = PARAM_ORDER.map(() => Math.random() * 2 - 1)
      const r = decodeAutoEnhanceCNNOutput(raw)
      for (const name of PARAM_ORDER) {
        const v = (r as Record<string, number>)[name]
        const { min, max } = PARAM_META[name]
        expect(v).toBeGreaterThanOrEqual(min)
        expect(v).toBeLessThanOrEqual(max)
      }
    }
  })
})

describe("blendAutoEnhance", () => {
  it("moves each heuristic value toward the model only as far as the model is reliable", () => {
    const heuristic = { exposure: 1, whites: 0, highlights: -20, shadows: 10 } as Partial<EditSettings>
    const cnn = { exposure: 2, whites: -60, highlights: 60, shadows: -40, saturation: 50 } as Partial<EditSettings>
    const out = blendAutoEnhance(heuristic, cnn) as Record<string, number>
    expect(out.exposure).toBeCloseTo(1.58) // trusted: exposure R² 0.58
    expect(out.whites).toBeCloseTo(-9) // barely: whites R² 0.15
    expect(out.highlights).toBeCloseTo(-10.4) // a wild +60 only nudges it: highlights R² 0.12
    expect(blendAutoEnhance({ highlights: -5 }, { highlights: 90 }).highlights).toBe(0) // recovery only: never above 0
    expect(out.shadows).toBe(0) // recovery only: never pushed below 0
    expect(out.saturation).toBeCloseTo(6.5) // not in the heuristic: starts from neutral 0
    expect(blendAutoEnhance(heuristic, null)).toEqual(heuristic)
  })
})
