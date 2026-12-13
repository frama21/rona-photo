import { describe, it, expect } from "vitest"
import { applyPv2Tone, pv2ToneEv } from "../../color/helpers/pv2-tone.helpers"
import type { Pv2Tone } from "../../color/types/pv2-tone.types"
import { PV2_BLACKS, PV2_HIGHLIGHTS, PV2_SHADOWS, PV2_WHITES } from "../../color/constants/pv2-tone.constants"

const zero: Pv2Tone = { contrast: 0, highlights: 0, shadows: 0, whites: 0, blacks: 0 }
const at = (ev: number) => 0.18 * 2 ** ev

describe("PV2 tone sliders", () => {
  it("are an exact identity at 0", () => {
    for (const ev of [-10, -3, 0, 2, 5]) expect(pv2ToneEv(at(ev), zero)).toBe(0)
    const c: [number, number, number] = [0.3, 0.1, 0.05]
    expect(applyPv2Tone(c, zero)).toEqual(c)
  })

  it("never touch black or produce NaN", () => {
    expect(pv2ToneEv(0, { ...zero, shadows: 1 })).toBe(0)
    expect(pv2ToneEv(-1, { ...zero, blacks: 1 })).toBe(0)
    expect(Number.isNaN(pv2ToneEv(NaN, { ...zero, contrast: 1 }))).toBe(false)
  })

  it("Highlights -100 pulls bright tones down (recovers headroom) and leaves shadows", () => {
    const t = { ...zero, highlights: -1 }
    expect(pv2ToneEv(at(3), t)).toBeCloseTo(-PV2_HIGHLIGHTS.ev, 3)
    expect(pv2ToneEv(at(-4), t)).toBe(0)
  })

  it("Shadows +100 lifts darks, not brights", () => {
    const t = { ...zero, shadows: 1 }
    expect(pv2ToneEv(at(-6), t)).toBeCloseTo(PV2_SHADOWS.ev, 3)
    expect(pv2ToneEv(at(1), t)).toBe(0)
  })

  it("Whites and Blacks act on the extremes only", () => {
    expect(pv2ToneEv(at(-1), { ...zero, whites: 1 })).toBe(0)
    expect(pv2ToneEv(at(3), { ...zero, whites: 1 })).toBeCloseTo(PV2_WHITES.ev, 3)
    expect(pv2ToneEv(at(0), { ...zero, blacks: -1 })).toBe(0)
    expect(pv2ToneEv(at(-8), { ...zero, blacks: -1 })).toBeCloseTo(-PV2_BLACKS.ev, 3)
  })

  it("Contrast pivots around middle grey", () => {
    const t = { ...zero, contrast: 1 }
    expect(pv2ToneEv(at(0), t)).toBeCloseTo(0, 6)
    expect(pv2ToneEv(at(2), t)).toBeGreaterThan(0)
    expect(pv2ToneEv(at(-2), t)).toBeLessThan(0)
  })

  it("keeps channel ratios (hue and saturation)", () => {
    const [r, g, b] = applyPv2Tone([0.4, 0.2, 0.1], { ...zero, highlights: -1, shadows: 1, contrast: 0.5 })
    expect(r / g).toBeCloseTo(2, 6)
    expect(g / b).toBeCloseTo(2, 6)
  })
})
