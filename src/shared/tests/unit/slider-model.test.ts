import { describe, it, expect } from "vitest"
import {
  fractionToValue,
  initialState,
  reduce,
  snap,
  valueForKey,
  valueToFraction
} from "@/shared/helpers/slider-model.helpers"
import type { SliderEffects, SliderEvent, SliderRange, SliderState } from "@/shared/types/slider-model.types"

const R: SliderRange = { min: -100, max: 100, step: 1 }
const EV: SliderRange = { min: -5, max: 5, step: 0.01 }

function run(events: SliderEvent[], range = R, start = 0) {
  let state: SliderState = initialState(start)
  const effects: SliderEffects[] = []
  for (const e of events) {
    const [next, fx] = reduce(state, e, range)
    state = next
    effects.push(fx)
  }
  return { state, effects }
}

describe("snap (SRS-CTL-003)", () => {
  it("clamps to the range and snaps to the step without float noise", () => {
    expect(snap(250, R)).toBe(100)
    expect(snap(-250, R)).toBe(-100)
    expect(snap(3.4, R)).toBe(3)
    expect(snap(0.1 + 0.2, EV)).toBe(0.3)
    expect(snap(1.005, EV)).toBe(1.01)
  })

  it("rejects non-finite input", () => {
    for (const bad of [NaN, Infinity, -Infinity]) expect(snap(bad, R)).toBeNull()
    expect(snap("5" as never, R)).toBeNull()
  })

  it("maps pointer fractions to values and back", () => {
    expect(fractionToValue(0, R)).toBe(-100)
    expect(fractionToValue(0.5, R)).toBe(0)
    expect(fractionToValue(1.7, R)).toBe(100)
    expect(fractionToValue(NaN, R)).toBeNull()
    expect(valueToFraction(0, R)).toBe(0.5)
    expect(valueToFraction(500, R)).toBe(1)
  })
})

describe("valueForKey (SRS-CTL-004)", () => {
  it("arrows step once, Shift ×10, Page keys 10 steps, Home/End jump", () => {
    expect(valueForKey("ArrowRight", false, 0, R)).toBe(1)
    expect(valueForKey("ArrowUp", false, 0, R)).toBe(1)
    expect(valueForKey("ArrowLeft", false, 0, R)).toBe(-1)
    expect(valueForKey("ArrowDown", false, 0, R)).toBe(-1)
    expect(valueForKey("ArrowRight", true, 0, R)).toBe(10)
    expect(valueForKey("PageUp", false, 0, R)).toBe(10)
    expect(valueForKey("PageDown", false, 0, R)).toBe(-10)
    expect(valueForKey("Home", false, 5, R)).toBe(-100)
    expect(valueForKey("End", false, 5, R)).toBe(100)
    expect(valueForKey("a", false, 5, R)).toBeNull()
  })

  it("never leaves the range", () => {
    expect(valueForKey("ArrowRight", true, 95, R)).toBe(100)
    expect(valueForKey("ArrowLeft", false, -100, R)).toBe(-100)
  })
})

describe("gestures (SRS-CTL-001, 002, 006)", () => {
  it("a drag emits live values and exactly one commit equal to the last live value", () => {
    const { effects, state } = run([
      { type: "drag-start", value: 10 },
      { type: "drag-move", value: 20 },
      { type: "drag-move", value: 30 },
      { type: "drag-end" }
    ])
    expect(effects.map(e => e.live)).toEqual([10, 20, 30, undefined])
    expect(effects.filter(e => e.commit !== undefined)).toEqual([{ commit: 30 }])
    expect(state).toEqual({ committed: 30, live: 30, gesture: "idle" })
  })

  it("a click that ends where it began commits nothing (no empty history entry)", () => {
    const { effects } = run([{ type: "drag-start", value: 0 }, { type: "drag-end" }])
    expect(effects.some(e => e.commit !== undefined)).toBe(false)
  })

  it("keys: many steps, one commit on settle", () => {
    const { effects } = run([
      { type: "change", value: 1 },
      { type: "change", value: 2 },
      { type: "change", value: 3 },
      { type: "settle" }
    ])
    expect(effects.filter(e => e.commit !== undefined)).toEqual([{ commit: 3 }])
    expect(effects.map(e => e.live)).toEqual([1, 2, 3, undefined])
  })

  it("Escape during a drag restores the pre-drag value and commits nothing", () => {
    const { effects, state } = run(
      [
        { type: "drag-start", value: 40 },
        { type: "drag-move", value: 50 },
        { type: "cancel" },
        { type: "drag-end" }
      ],
      R,
      7
    )
    expect(effects[2]).toEqual({ live: 7 })
    expect(effects.some(e => e.commit !== undefined)).toBe(false)
    expect(state).toEqual({ committed: 7, live: 7, gesture: "idle" })
  })

  it("Escape while typing/stepping also reverts", () => {
    const { effects, state } = run([{ type: "change", value: 9 }, { type: "cancel" }], R, 2)
    expect(effects[1]).toEqual({ live: 2 })
    expect(state.live).toBe(2)
  })

  it("non-finite and out-of-range input is rejected or clamped, never emitted raw", () => {
    const { effects } = run([{ type: "change", value: NaN }, { type: "change", value: 1e9 }, { type: "settle" }])
    expect(effects[0]).toEqual({})
    expect(effects[1]).toEqual({ live: 100 })
    expect(effects[2]).toEqual({ commit: 100 })
  })

  it("a pointer drag ignores key changes; a key gesture ignores drag moves", () => {
    expect(
      run([
        { type: "drag-start", value: 5 },
        { type: "change", value: 50 }
      ]).effects[1]
    ).toEqual({})
    expect(
      run([
        { type: "change", value: 5 },
        { type: "drag-move", value: 50 }
      ]).effects[1]
    ).toEqual({})
  })

  it("external changes are adopted when idle (undo/reset) and ignored mid-gesture", () => {
    expect(run([{ type: "external", value: 33 }]).state).toEqual({ committed: 33, live: 33, gesture: "idle" })
    const mid = run([
      { type: "drag-start", value: 5 },
      { type: "external", value: 33 }
    ])
    expect(mid.state.live).toBe(5)
  })
})

describe("property: random interaction sequences", () => {
  function rng(seed: number) {
    let s = seed >>> 0
    return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32
  }

  it("commit == last live value, values stay in range, commits never exceed gestures, cancel never commits", () => {
    const rand = rng(42)
    for (let round = 0; round < 400; round++) {
      let state = initialState(snap(rand() * 200 - 100, R) as number)
      let lastLive = state.live
      let gestures = 0
      let commits = 0
      const n = 5 + Math.floor(rand() * 40)
      for (let i = 0; i < n; i++) {
        const value = rand() < 0.05 ? (rand() < 0.5 ? NaN : Infinity) : rand() * 400 - 200
        const kinds = ["drag-start", "drag-move", "drag-end", "change", "settle", "cancel", "external"] as const
        const type = kinds[Math.floor(rand() * kinds.length)]
        const event = (
          type === "drag-end" || type === "settle" || type === "cancel" ? { type } : { type, value }
        ) as SliderEvent
        const before = state
        const [next, fx] = reduce(state, event, R)
        if (before.gesture === "idle" && (type === "drag-start" || type === "change") && Number.isFinite(value))
          gestures++
        if (fx.live !== undefined) {
          expect(fx.live).toBeGreaterThanOrEqual(R.min)
          expect(fx.live).toBeLessThanOrEqual(R.max)
          lastLive = fx.live
        }
        if (fx.commit !== undefined) {
          commits++
          expect(fx.commit).toBe(next.live) // CTL-002: committed value equals the last live value
          expect(fx.commit).toBe(lastLive)
          expect(type === "drag-end" || type === "settle").toBe(true) // only a gesture end commits
        }
        if (type === "cancel") expect(fx.commit).toBeUndefined()
        expect(next.live).toBeGreaterThanOrEqual(R.min)
        expect(next.live).toBeLessThanOrEqual(R.max)
        if (type === "external" && before.gesture === "idle") lastLive = next.live
        state = next
      }
      expect(commits).toBeLessThanOrEqual(gestures)
    }
  })
})
