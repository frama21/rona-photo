import { describe, it, expect } from "vitest"
import {
  cameraProfileFor,
  createDisplayFinisher,
  finishPv2,
  profileCurve,
  profileLook,
  profileUniforms,
  srgbToWorking
} from "../../color/profiles/helpers/camera-profile.helper"
import {
  CAMERA_PROFILES,
  LINEAR_PROFILE,
  LUMEN_COLOR,
  LUMEN_NEUTRAL,
  PROFILE_UNIFORM_FLOATS
} from "../../color/profiles/constants/camera-profiles.constant"
import { linearToSrgb } from "../../color/helpers/raw-transfer.helper"

const grey = (v: number): [number, number, number] => [v, v, v]
const chroma = ([r, g, b]: number[]) => Math.hypot((2 * r - g - b) / Math.sqrt(6), (g - b) / Math.SQRT2)

describe("base curve", () => {
  it("is monotonic, starts at 0 and never exceeds 1", () => {
    for (const p of [LUMEN_COLOR, LUMEN_NEUTRAL]) {
      let prev = 0
      for (let ev = -12; ev <= 6; ev += 0.25) {
        const y = profileCurve(2 ** ev, p.curve!)
        expect(y).toBeGreaterThanOrEqual(prev)
        expect(y).toBeLessThanOrEqual(1)
        prev = y
      }
      expect(profileCurve(0, p.curve!)).toBe(0)
      expect(profileCurve(-1, p.curve!)).toBe(0)
    }
  })

  it("lifts midtones by about the camera's +0.6 EV over PV2 linear and rolls highlights off softly", () => {
    // Scene grey 0.09 (+1 EV baseline → 0.18): the fitted camera curve puts it well above linear.
    expect(profileCurve(0.18, LUMEN_COLOR.curve!)).toBeGreaterThan(0.18 * 1.4)
    // Shoulder: +1 EV above the pivot gains far less than 2x.
    const a = profileCurve(0.5, LUMEN_COLOR.curve!)
    expect(profileCurve(1, LUMEN_COLOR.curve!) / a).toBeLessThan(1.4)
  })

  it("keeps Neutral's midtone level and makes it flatter than Color", () => {
    const mid = (p: typeof LUMEN_COLOR) => profileCurve(0.125, p.curve!)
    expect(mid(LUMEN_NEUTRAL)).toBeCloseTo(mid(LUMEN_COLOR), 2)
    const slope = (p: typeof LUMEN_COLOR) => profileCurve(0.25, p.curve!) / profileCurve(0.0625, p.curve!)
    expect(slope(LUMEN_NEUTRAL)).toBeLessThan(slope(LUMEN_COLOR))
  })
})

describe("look", () => {
  it("keeps greys grey", () => {
    for (const p of Object.values(CAMERA_PROFILES)) {
      const [r, g, b] = profileLook(grey(0.4), p)
      expect(r).toBeCloseTo(0.4, 6)
      expect(g).toBeCloseTo(0.4, 6)
      expect(b).toBeCloseTo(0.4, 6)
    }
  })

  it("boosts foliage greens but not skin", () => {
    const foliage: [number, number, number] = [0.2, 0.3, 0.08]
    expect(chroma(profileLook(foliage, LUMEN_COLOR)) / chroma(foliage)).toBeGreaterThan(LUMEN_COLOR.saturation)
    const skin: [number, number, number] = [0.6, 0.4, 0.3]
    const out = profileLook(skin, LUMEN_COLOR)
    expect(chroma(out) / chroma(skin)).toBeCloseTo(LUMEN_COLOR.saturation, 2)
  })

  it("rotates only saturated blues away from purple", () => {
    const hue = ([r, g, b]: number[]) =>
      (Math.atan2((g - b) / Math.SQRT2, (2 * r - g - b) / Math.sqrt(6)) * 180) / Math.PI
    const vivid: [number, number, number] = [0.05, 0.12, 0.6]
    const dull: [number, number, number] = [0.3, 0.32, 0.36]
    const shift = (c: [number, number, number]) => hue(profileLook(c, LUMEN_COLOR)) - hue(c)
    expect(Math.abs(shift(vivid))).toBeGreaterThan(1)
    expect(Math.abs(shift(dull))).toBeLessThan(0.5)
  })
})

describe("finishPv2", () => {
  it("Linear is a plain sRGB encode", () => {
    const out = finishPv2(srgbToWorking([0.2, 0.2, 0.2]), LINEAR_PROFILE, 1)
    out.forEach(v => expect(v).toBeCloseTo(linearToSrgb(0.2), 4))
  })

  it("Amount 0 equals Linear, 100 is the profile, 200 goes further", () => {
    const work = srgbToWorking([0.1, 0.12, 0.05])
    const off = finishPv2(work, LUMEN_COLOR, 0)
    const lin = finishPv2(work, LINEAR_PROFILE, 1)
    off.forEach((v, i) => expect(v).toBeCloseTo(lin[i], 6))
    const on = finishPv2(work, LUMEN_COLOR, 1)
    const more = finishPv2(work, LUMEN_COLOR, 2)
    expect(more[1] - off[1]).toBeCloseTo(2 * (on[1] - off[1]), 5)
  })

  it("never returns negative or NaN values", () => {
    for (const w of [
      [-1, 0.5, 0.2],
      [0, 0, 0],
      [5, 5, 5],
      [1e-9, 0, 1]
    ] as [number, number, number][])
      for (const p of Object.values(CAMERA_PROFILES))
        finishPv2(w, p, 2).forEach(v => {
          expect(Number.isNaN(v)).toBe(false)
          expect(v).toBeGreaterThanOrEqual(0)
        })
  })
})

describe("profile data and packing", () => {
  it("falls back to LUMEN Color for unknown ids", () => {
    expect(cameraProfileFor("nope")).toBe(LUMEN_COLOR)
    expect(cameraProfileFor("lumen-neutral")).toBe(LUMEN_NEUTRAL)
  })

  it("packs curve, look, two sectors and gates", () => {
    const d = profileUniforms(LUMEN_COLOR, 1.5)
    expect(d.length).toBe(PROFILE_UNIFORM_FLOATS)
    expect(Array.from(d.slice(0, 4))).toEqual(Array.from(new Float32Array([1.45, 0.3896, 1.051, 1])))
    expect(d[5]).toBe(1.5)
    expect(d[17]).toBeCloseTo(0.5, 6)
    expect(Array.from(profileUniforms(LINEAR_PROFILE, 1).slice(0, 4))).toEqual([0, 0, 0, 0])
  })
})

describe("createDisplayFinisher", () => {
  it("matches finishPv2 within one 8-bit code for every profile", () => {
    for (const p of Object.values(CAMERA_PROFILES)) {
      const finish = createDisplayFinisher(p)
      const out = new Uint8ClampedArray(4)
      let worst = 0
      for (let i = 0; i < 3000; i++) {
        const work: [number, number, number] = [
          ((i * 37) % 997) / 400,
          ((i * 53) % 991) / 500,
          ((i * 71) % 983) / 450
        ]
        finish(out, 0, ...work)
        const ref = finishPv2(work, p, 1).map(v => Math.round(Math.min(Math.max(v, 0), 1) * 255))
        for (let c = 0; c < 3; c++) worst = Math.max(worst, Math.abs(out[c] - ref[c]))
      }
      expect(worst).toBeLessThanOrEqual(1)
    }
  })
})
