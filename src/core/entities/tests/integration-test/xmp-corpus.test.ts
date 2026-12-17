/**
 * XMP read-back (SRS-FTR-001/002/005, TC-128/130): camera-raw sidecars import without error, values are mapped,
 * clamped and finite, unknown keys are preserved, and RONA → XMP → RONA returns the same values. The two camera-raw
 * fixtures are written to the documented `crs:` schema (synthetic — no real customer photo or catalogue is in the repo).
 */
import { describe, it, expect } from "bun:test"
import { readFileSync } from "node:fs"
import { createDefaultEditSettings } from "../../edit-settings/helpers/defaults.helpers"
import type { EditSettings } from "../../edit-settings/types"
import { hydrateEditSettings } from "../../edit-settings/helpers/hydrate.helpers"
import { editSettingsToXmpString } from "../../xmp/helpers/write.helpers"
import { parseXmpString } from "../../xmp/helpers/read.helpers"
import type { ImageRecord } from "../../image-record/types"

const fixture = (name: string) => readFileSync(`src/test/fixtures/xmp/${name}.xmp`, "utf8")

describe("Camera-raw sidecar (attribute form)", () => {
  const parsed = parseXmpString(fixture("lr-classic-basic"))
  const s = hydrateEditSettings(parsed.settings)

  it("maps the basic panel, colour, detail and effects onto EditSettings", () => {
    expect(s.exposure).toBeCloseTo(0.85)
    expect(s.contrast).toBe(12)
    expect(s.highlights).toBe(-45)
    expect(s.shadows).toBe(30)
    expect(s.whites).toBe(5)
    expect(s.blacks).toBe(-10)
    expect(s.clarity).toBe(15)
    expect(s.dehaze).toBe(8)
    expect(s.vibrance).toBe(20)
    expect(s.saturation).toBe(-5)
    expect(s.temp).toBe(5350)
    expect(s.tint).toBe(8)
    expect(s.sharpening.amount).toBe(40)
    expect(s.noiseReduction.color).toBe(25)
    expect(s.grain.amount).toBe(20)
    expect(s.vignette.amount).toBe(-18)
    expect(s.hsl.red.hue).toBe(-10)
    expect(s.hsl.orange.sat).toBe(15)
    expect(s.hsl.blue.lum).toBe(-20)
    expect(s.colorGrading.shadows.hue).toBe(220)
  })

  it("maps the crop rectangle and angle, and the star rating and colour label", () => {
    expect(s.crop.enabled).toBe(true)
    expect(s.crop.angle).toBeCloseTo(-1.25)
    expect(s.crop.rect.x).toBeCloseTo(0.04)
    expect(s.crop.rect.y).toBeCloseTo(0.05)
    expect(s.crop.rect.width).toBeCloseTo(0.92)
    expect(s.crop.rect.height).toBeCloseTo(0.9)
    expect(parsed.rating).toBe(4)
    expect(parsed.label).toBe("Blue")
  })

  it("keeps what RONA does not model (Texture, local masks, process version) for a lossless re-emit", () => {
    const keys = Object.keys(parsed.unmapped ?? {})
    for (const k of ["Version", "ProcessVersion", "Texture", "MaskGroupBasedCorrections"])
      expect(keys).toContain(k)
  })

  it("maps the PV2012 tone curve onto the curve (ADR-0052) instead of keeping it verbatim", () => {
    expect(parsed.unmapped?.ToneCurvePV2012).toBeUndefined()
    const point = s.toneCurve.rgb.find(([x]) => Math.round(x * 255) === 64)
    expect(point && Math.round(point[1] * 255)).toBe(58)
  })
})

describe("Camera-raw sidecar (element form, black and white)", () => {
  const parsed = parseXmpString(fixture("lr-element-form"))
  it("reads element-form values, a monochrome conversion and the rating", () => {
    const s = hydrateEditSettings(parsed.settings)
    expect(s.exposure).toBeCloseTo(-1.35)
    expect(s.contrast).toBe(25)
    expect(s.temp).toBe(6200)
    expect(s.saturation).toBe(-100)
    expect(s.monochrome).toBe(true)
    expect(s.sharpening.amount).toBe(65)
    expect(parsed.rating).toBe(2)
    expect(parsed.unmapped).toHaveProperty("UprightVersion")
  })
})

describe("hostile sidecar: the same trust boundary as presets (SRS-FTR-002)", () => {
  const parsed = parseXmpString(fixture("hostile"))
  const s = hydrateEditSettings(parsed.settings)

  it("never produces a non-finite or out-of-range value", () => {
    const numbers: number[] = []
    const walk = (v: unknown) => {
      if (typeof v === "number") numbers.push(v)
      else if (v && typeof v === "object") Object.values(v).forEach(walk)
    }
    walk(s)
    expect(numbers.every(Number.isFinite)).toBe(true)
    expect(s.highlights).toBeGreaterThanOrEqual(-100)
    expect(s.highlights).toBeLessThanOrEqual(100)
    expect(s.sharpening.amount).toBeLessThanOrEqual(150)
    const { x, y, width, height } = s.crop.rect
    expect(x).toBeGreaterThanOrEqual(0)
    expect(y).toBeGreaterThanOrEqual(0)
    expect(x + width).toBeLessThanOrEqual(1.0000001)
    expect(y + height).toBeLessThanOrEqual(1.0000001)
    expect(width).toBeGreaterThan(0)
    expect(height).toBeGreaterThan(0)
  })

  it("clamps the rating, drops unparsable numbers to the default, and cannot pollute prototypes", () => {
    expect(parsed.rating).toBe(5)
    expect(s.contrast).toBe(0) // NaN
    expect(s.whites).toBe(0) // "abc"
    expect(s.blacks).toBe(0) // ""
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
    expect(Object.prototype).not.toHaveProperty("polluted")
  })
})

/** Small seeded generator so a failure reproduces. */
function rng(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function image(settings: EditSettings): ImageRecord {
  return {
    id: "x",
    fileName: "a.jpg",
    editSettings: settings,
    rating: 0,
    colorLabel: "none",
    masks: []
  } as unknown as ImageRecord
}

describe("round trip RONA → XMP → RONA (SRS-FTR-005, TC-130)", () => {
  it("returns every mapped value within one slider unit (integer sliders) over 200 random settings", () => {
    const rand = rng(20260920)
    const int = (lo: number, hi: number) => Math.round(lo + rand() * (hi - lo))
    for (let n = 0; n < 200; n++) {
      const s = createDefaultEditSettings()
      s.exposure = Math.round((rand() * 10 - 5) * 100) / 100
      s.contrast = int(-100, 100)
      s.highlights = int(-100, 100)
      s.shadows = int(-100, 100)
      s.whites = int(-100, 100)
      s.blacks = int(-100, 100)
      s.vibrance = int(-100, 100)
      s.saturation = int(-100, 100)
      s.clarity = int(-100, 100)
      s.dehaze = int(-100, 100)
      s.temp = int(2000, 12000)
      s.tint = int(-150, 150)
      s.sharpening.amount = int(0, 150)
      s.noiseReduction.luminance = int(0, 100)
      s.grain.amount = int(0, 100)
      s.vignette.amount = int(-100, 100)
      s.hsl.green.hue = int(-100, 100)
      s.hsl.purple.lum = int(-100, 100)
      s.crop = {
        ...s.crop,
        enabled: true,
        angle: Math.round((rand() * 20 - 10) * 100) / 100,
        rect: { x: 0.1, y: 0.1, width: 0.5, height: 0.6 }
      }

      const back = hydrateEditSettings(parseXmpString(editSettingsToXmpString(image(s))).settings)
      for (const key of [
        "contrast",
        "highlights",
        "shadows",
        "whites",
        "blacks",
        "vibrance",
        "saturation",
        "clarity",
        "dehaze",
        "tint"
      ] as const)
        expect(Math.abs(back[key] - s[key])).toBeLessThanOrEqual(1)
      expect(Math.abs(back.exposure - s.exposure)).toBeLessThanOrEqual(0.01)
      expect(Math.abs(back.temp - s.temp)).toBeLessThanOrEqual(1) // documented tolerance: one kelvin
      expect(Math.abs(back.sharpening.amount - s.sharpening.amount)).toBeLessThanOrEqual(1)
      expect(Math.abs(back.grain.amount - s.grain.amount)).toBeLessThanOrEqual(1)
      expect(Math.abs(back.vignette.amount - s.vignette.amount)).toBeLessThanOrEqual(1)
      expect(Math.abs(back.hsl.green.hue - s.hsl.green.hue)).toBeLessThanOrEqual(1)
      expect(Math.abs(back.hsl.purple.lum - s.hsl.purple.lum)).toBeLessThanOrEqual(1)
      expect(Math.abs(back.crop.angle - s.crop.angle)).toBeLessThanOrEqual(0.01)
      expect(Math.abs(back.crop.rect.width - s.crop.rect.width)).toBeLessThanOrEqual(0.001)
    }
  })
})
