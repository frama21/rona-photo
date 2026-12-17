import { describe, it, expect } from "bun:test"
import { createDefaultEditSettings } from "../../../../entities/edit-settings/helpers/defaults.helpers"
import { detailScaleFor, scaledReach, sharpenTerms } from "../../../helpers/detail-scale.helpers"
import { computeHaloPx, haloForPass } from "../../../../export/helpers/halo.helpers"

const settings = () => createDefaultEditSettings()

describe("detailScaleFor (ADR-0049)", () => {
  it("is 1 at Develop's size and scales with the output", () => {
    const s = settings()
    const big = { width: 6000, height: 4000 }
    expect(detailScaleFor({ width: 1920, height: 1280 }, { width: 6000, height: 4000 }, s, true, 6000)).toBe(1)
    expect(detailScaleFor(big, big, s, true)).toBeCloseTo(3.125, 6)
    expect(detailScaleFor({ width: 2048, height: 1365 }, big, s, true)).toBeCloseTo(1.0667, 3)
    expect(detailScaleFor({ width: 1280, height: 853 }, big, s, true)).toBeCloseTo(0.6667, 3)
  })

  it("is 1 for the golden frame (480 px original)", () => {
    const f = { width: 480, height: 320 }
    expect(detailScaleFor(f, f, settings(), true)).toBe(1)
  })

  it("does not change with the crop", () => {
    const s = settings()
    s.crop = { ...s.crop, enabled: true, rect: { x: 0.1, y: 0.1, width: 0.5, height: 0.5 } }
    // The same 6000 px frame cropped to half: output 3000 px wide, still 6000 px per frame.
    expect(detailScaleFor({ width: 3000, height: 2000 }, { width: 6000, height: 4000 }, s, true)).toBeCloseTo(
      3.125,
      6
    )
    // The crop tool shows the uncropped frame.
    expect(detailScaleFor({ width: 6000, height: 4000 }, { width: 6000, height: 4000 }, s, false)).toBeCloseTo(
      3.125,
      6
    )
  })

  it("follows the long edge through a quarter turn", () => {
    const s = settings()
    s.geometry.rotate90 = 90
    expect(detailScaleFor({ width: 4000, height: 6000 }, { width: 6000, height: 4000 }, s, true)).toBeCloseTo(
      3.125,
      6
    )
  })

  it("snaps crop rounding at Develop's size to exactly 1", () => {
    const s = settings()
    s.crop = { ...s.crop, enabled: true, rect: { x: 0, y: 0, width: 0.3333, height: 0.3333 } }
    expect(detailScaleFor({ width: 640, height: 427 }, { width: 1920, height: 1280 }, s, true)).toBe(1)
  })

  it("project previews above 1920 scale up (accepted)", () => {
    const f = { width: 3840, height: 2560 }
    expect(detailScaleFor(f, f, settings(), true, 6000)).toBe(2)
  })
})

describe("halo and sharpening terms", () => {
  it("grows the halo only above scale 1", () => {
    const s = settings()
    expect(scaledReach(14, 0.5)).toBe(14)
    expect(scaledReach(14, 3.125)).toBe(44)
    expect(haloForPass("BLUR", s, 3.125)).toBe(44)
    expect(computeHaloPx(s, 1)).toBe(computeHaloPx(s))
    expect(computeHaloPx(s, 3.125)).toBe(46)
    s.sharpening.radius = 3
    expect(haloForPass("FINISH", s, 3.125)).toBe(Math.ceil(9.375) + 1)
  })

  it("merges output sharpening into one term at scale 1 and splits it otherwise", () => {
    const sh = { amount: 40, radius: 1.5, detail: 25, masking: 0 }
    expect(sharpenTerms(sh, 1, 25)).toEqual({ amount: 0.65, radius: 1.5, outAmount: 0, outRadius: 1.5 })
    expect(sharpenTerms(sh, 1, 0).amount).toBe(0.4)
    expect(sharpenTerms({ ...sh, amount: 140 }, 1, 50).amount).toBe(1.5)
    expect(sharpenTerms(sh, 2, 25)).toEqual({ amount: 0.4, radius: 3, outAmount: 0.25, outRadius: 1.5 })
  })
})
