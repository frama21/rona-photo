import { describe, it, expect } from "vitest"
import { clamp, clamp01, lerp, mapRange, smoothstep, roundTo, degToRad } from "@/core/helpers/math.helpers"

describe("clamp", () => {
  it("clamps to bounds", () => {
    expect(clamp(5, 0, 10)).toBe(5)
    expect(clamp(-1, 0, 10)).toBe(0)
    expect(clamp(11, 0, 10)).toBe(10)
  })
})

describe("lerp / mapRange", () => {
  it("interpolates linearly", () => {
    expect(lerp(0, 10, 0.5)).toBe(5)
    expect(mapRange(5, 0, 10, 0, 100)).toBe(50)
    expect(mapRange(0, 0, 0, 3, 7)).toBe(3) // degenerate input range
  })
})

describe("smoothstep", () => {
  it("is 0/1 at edges and smooth in between", () => {
    expect(smoothstep(0, 1, -1)).toBe(0)
    expect(smoothstep(0, 1, 2)).toBe(1)
    expect(smoothstep(0, 1, 0.5)).toBeCloseTo(0.5)
  })
})

describe("roundTo", () => {
  it("rounds with float safety", () => {
    expect(roundTo(0.1 + 0.2, 2)).toBe(0.3)
    expect(roundTo(1.005, 2)).toBe(1.01)
  })
})

describe("degToRad", () => {
  it("converts degrees", () => {
    expect(degToRad(180)).toBeCloseTo(Math.PI)
  })
})

describe("clamp01", () => {
  it("clamps to [0, 1] and passes values through", () => {
    expect([clamp01(-0.5), clamp01(0), clamp01(0.3), clamp01(1), clamp01(7)]).toEqual([0, 0, 0.3, 1, 1])
  })
})
