import { describe, it, expect } from "bun:test"
import {
  cameraProfileFor,
  createDisplayFinisher,
  finishPv2,
  profileCurve,
  profileLook,
  profileUniforms,
  srgbToWorking
} from "../../../profiles/helpers"
import {
  CAMERA_PROFILES,
  DISPLAY_MID_GREY,
  LINEAR_PROFILE,
  PROFILE_UNIFORM_FLOATS,
  RONA_COLOR,
  RONA_NEUTRAL
} from "../../../profiles/constants"
import { linearToSrgb } from "../../../helpers/raw-transfer.helpers"

const grey = (v: number): [number, number, number] => [v, v, v]
const chroma = ([r, g, b]: number[]) => Math.hypot((2 * r - g - b) / Math.sqrt(6), (g - b) / Math.SQRT2)

describe("base curve", () => {
  it("is monotonic, starts at 0 and never exceeds 1", () => {
    for (const p of [RONA_COLOR, RONA_NEUTRAL]) {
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

  it("is anchored globally: scene middle grey renders to display middle grey (L* 50) for every bundled curve", () => {
    for (const p of [RONA_COLOR, RONA_NEUTRAL])
      expect(profileCurve(0.18, p.curve!)).toBeCloseTo(DISPLAY_MID_GREY, 3)
  })

  it("rolls highlights off softly", () => {
    const a = profileCurve(1, RONA_COLOR.curve!)
    expect(profileCurve(2, RONA_COLOR.curve!) / a).toBeLessThan(1.4)
  })

  it("keeps Neutral's midtone level and makes it flatter than Color", () => {
    const mid = (p: typeof RONA_COLOR) => profileCurve(0.18, p.curve!)
    expect(mid(RONA_NEUTRAL)).toBeCloseTo(mid(RONA_COLOR), 3)
    const slope = (p: typeof RONA_COLOR) => profileCurve(0.25, p.curve!) / profileCurve(0.0625, p.curve!)
    expect(slope(RONA_NEUTRAL)).toBeLessThan(slope(RONA_COLOR))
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

  it("has no camera-specific hue corrections in the global profiles", () => {
    for (const p of Object.values(CAMERA_PROFILES)) expect(p.sectors).toEqual([])
  })

  // Sector machinery (kept for future per-camera profiles), exercised with a synthetic profile.
  const SECTORED = {
    ...RONA_COLOR,
    sectors: [
      { center: 95, width: 30, hueShift: -10, saturation: 1.3, minChroma: 0 },
      { center: 235, width: 20, hueShift: -5, saturation: 1, minChroma: 0.5 }
    ],
    protect: { center: 35, width: 15 }
  }

  it("a sector boosts its hues but not protected skin", () => {
    const foliage: [number, number, number] = [0.2, 0.3, 0.08]
    expect(chroma(profileLook(foliage, SECTORED)) / chroma(foliage)).toBeGreaterThan(SECTORED.saturation)
    const skin: [number, number, number] = [0.6, 0.4, 0.3]
    expect(Math.abs(chroma(profileLook(skin, SECTORED)) / chroma(skin) - SECTORED.saturation)).toBeLessThan(0.02)
  })

  it("a chroma-gated sector rotates only saturated colours", () => {
    const hue = ([r, g, b]: number[]) =>
      (Math.atan2((g - b) / Math.SQRT2, (2 * r - g - b) / Math.sqrt(6)) * 180) / Math.PI
    const vivid: [number, number, number] = [0.05, 0.12, 0.6]
    const dull: [number, number, number] = [0.3, 0.32, 0.36]
    const shift = (c: [number, number, number]) => hue(profileLook(c, SECTORED)) - hue(c)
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
    const off = finishPv2(work, RONA_COLOR, 0)
    const lin = finishPv2(work, LINEAR_PROFILE, 1)
    off.forEach((v, i) => expect(v).toBeCloseTo(lin[i], 6))
    const on = finishPv2(work, RONA_COLOR, 1)
    const more = finishPv2(work, RONA_COLOR, 2)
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
  it("falls back to RONA Color for unknown ids", () => {
    expect(cameraProfileFor("nope")).toBe(RONA_COLOR)
    expect(cameraProfileFor("rona-neutral")).toBe(RONA_NEUTRAL)
  })

  it("packs curve, look, two sectors and gates", () => {
    const d = profileUniforms(RONA_COLOR, 1.5)
    expect(d).toHaveLength(PROFILE_UNIFORM_FLOATS)
    const c = RONA_COLOR.curve!
    expect(Array.from(d.slice(0, 4))).toEqual(Array.from(new Float32Array([c.contrast, c.pivot, c.white, 1])))
    expect(d[5]).toBe(1.5)
    expect(Array.from(d.slice(8, 20))).toEqual(new Array(12).fill(0)) // no sectors, no gates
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

/** A valid photo match (ADR-0032). */
const good = {
  curve: { contrast: 1.2, pivot: 0.6, white: 1.2 },
  saturation: 1.05,
  sectors: [{ center: 120, width: 40, hueShift: 3, saturation: 1.1 }]
}

describe("cameraProfileFor with a photo match", () => {
  it("uses the match for the default profile only", () => {
    expect(cameraProfileFor("rona-color", good).curve).toEqual(good.curve)
    expect(cameraProfileFor("rona-color", good).sectors).toHaveLength(1)
    expect(cameraProfileFor("rona-neutral", good).curve).not.toEqual(good.curve)
    expect(cameraProfileFor("linear", good).curve).toBeNull()
    expect(cameraProfileFor("rona-color")).toBe(RONA_COLOR)
  })
})

describe("hue sectors, plain and chroma-gated", () => {
  const plain = { center: 120, width: 60, hueShift: 15, saturation: 1.3, minChroma: 0 }
  const gated = { center: 240, width: 60, hueShift: -20, saturation: 0.6, minChroma: 0.2 }

  it("packs both sectors with their gates", () => {
    const d = profileUniforms({ ...RONA_COLOR, sectors: [plain, gated] }, 1)
    expect(Array.from(d.slice(8, 16))).toEqual([120, 60, 15, Math.fround(1.3), 240, 60, -20, Math.fround(0.6)])
    expect([d[16], d[17]]).toEqual([0, Math.fround(0.2)])
  })

  it.each([
    ["two plain sectors (a photo match)", [plain, { ...gated, minChroma: 0 }]],
    ["a gated sector", [gated]]
  ])("the display finisher applies %s as finishPv2 does, within one 8-bit code", (_name, sectors) => {
    const profile = { ...RONA_COLOR, sectors }
    const finish = createDisplayFinisher(profile)
    const without = createDisplayFinisher(RONA_COLOR)
    const out = new Uint8ClampedArray(4)
    const base = new Uint8ClampedArray(4)
    let worst = 0
    let changed = 0
    for (let i = 0; i < 3000; i++) {
      const work: [number, number, number] = [
        ((i * 37) % 997) / 1500,
        ((i * 53) % 991) / 1500,
        ((i * 71) % 983) / 1500
      ]
      finish(out, 0, ...work)
      without(base, 0, ...work)
      const ref = finishPv2(work, profile, 1).map(v => Math.round(Math.min(Math.max(v, 0), 1) * 255))
      for (let c = 0; c < 3; c++) {
        worst = Math.max(worst, Math.abs(out[c] - ref[c]))
        changed = Math.max(changed, Math.abs(out[c] - base[c]))
      }
    }
    expect(worst).toBeLessThanOrEqual(1)
    expect(changed).toBeGreaterThan(10)
  })
})
