/** Tone curve (ADR-0052): untrusted points are cleaned, the curves pass their points, and identity changes nothing. */
import { describe, it, expect } from "vitest"
import {
  applyPartialSettings,
  createDefaultEditSettings,
  createDefaultToneCurve,
  hydrateEditSettings,
  isPanelModified,
  parametricCurve,
  pointCurve,
  resetPanel,
  sampleToneCurve,
  sanitizeCurvePoints,
  toneCurveTable
} from "@/shared/entities/edit-settings"
import { applyAdjustmentsCPU } from "@/core/render/helpers/cpu-renderer.helpers"

describe("sanitizeCurvePoints", () => {
  it("sorts, clamps, drops junk and near-duplicates", () => {
    expect(sanitizeCurvePoints([[1.5, 1], "x", [0.5, -2], [0, 0], [0.502, 0.9], [Number.NaN, 0.3]])).toEqual([
      [0, 0],
      [0.5, 0],
      [1, 1]
    ])
  })

  it("falls back to a straight line", () => {
    expect(sanitizeCurvePoints(null)).toEqual([
      [0, 0],
      [1, 1]
    ])
    expect(sanitizeCurvePoints([[0.3, 0.3]])).toHaveLength(2)
  })

  it("caps the point count and keeps the white point", () => {
    const many = Array.from({ length: 40 }, (_, i) => [i / 39, i / 39])
    const out = sanitizeCurvePoints(many)
    expect(out).toHaveLength(16)
    expect(out.at(-1)).toEqual([1, 1])
  })
})

describe("pointCurve", () => {
  it("passes through its points and stays inside 0..1", () => {
    const pts: [number, number][] = [
      [0, 0],
      [0.25, 0.4],
      [0.75, 0.6],
      [1, 1]
    ]
    const f = pointCurve(pts)
    for (const [x, y] of pts) expect(f(x)).toBeCloseTo(y, 6)
    const steep = pointCurve([
      [0, 0],
      [0.5, 1],
      [0.55, 0],
      [1, 1]
    ])
    for (let x = 0; x <= 1; x += 0.01) {
      expect(steep(x)).toBeGreaterThanOrEqual(0)
      expect(steep(x)).toBeLessThanOrEqual(1)
    }
  })

  it("is flat beyond moved end points", () => {
    const f = pointCurve([
      [0.1, 0.2],
      [0.9, 0.8]
    ])
    expect(f(0)).toBeCloseTo(0.2)
    expect(f(1)).toBeCloseTo(0.8)
  })
})

describe("parametricCurve", () => {
  it("lifts its region, keeps black and white, never falls", () => {
    const curve = { ...createDefaultToneCurve(), shadows: 100, darks: -100, highlights: -100 }
    const f = parametricCurve(curve)
    expect(f(0)).toBe(0)
    expect(f(1)).toBeCloseTo(1)
    expect(f(0.125)).toBeGreaterThan(0.125)
    expect(f(0.875)).toBeLessThan(0.875)
    for (let x = 0.01; x <= 1; x += 0.01) expect(f(x)).toBeGreaterThanOrEqual(f(x - 0.01) - 1e-9)
  })
})

describe("toneCurveTable", () => {
  it("is null for the default curve so unedited photos render as before", () => {
    expect(toneCurveTable(createDefaultToneCurve())).toBeNull()
  })

  it("applies RGB then the channel curve", () => {
    const curve = createDefaultToneCurve()
    curve.rgb = [
      [0, 0],
      [1, 0.5]
    ]
    curve.red = [
      [0, 1],
      [1, 1]
    ]
    const t = toneCurveTable(curve)!
    expect(sampleToneCurve(t, 0, 0.2)).toBeCloseTo(1)
    expect(sampleToneCurve(t, 1, 1)).toBeCloseTo(0.5)
    expect(sampleToneCurve(t, 2, 0.5)).toBeCloseTo(0.25)
  })

  it("bends the CPU render", () => {
    const settings = createDefaultEditSettings()
    settings.toneCurve.rgb = [
      [0, 1],
      [1, 1]
    ]
    const img = { data: new Uint8ClampedArray([10, 128, 200, 255]), width: 1, height: 1 } as ImageData
    applyAdjustmentsCPU(img, settings)
    expect([...img.data.slice(0, 3)]).toEqual([255, 255, 255])
  })
})

describe("tone curve in settings", () => {
  it("hydrates old settings and junk to the default", () => {
    expect(hydrateEditSettings({ exposure: 1 }).toneCurve).toEqual(createDefaultToneCurve())
    const junk = hydrateEditSettings({ toneCurve: { rgb: "x", shadows: 1e9, midtoneSplit: 2 } }).toneCurve
    expect(junk.rgb).toHaveLength(2)
    expect(junk.shadows).toBe(100)
    expect(junk.shadowSplit).toBeLessThan(junk.midtoneSplit)
  })

  it("belongs to Light: reset and partial presets", () => {
    const settings = createDefaultEditSettings()
    settings.toneCurve.blue = [
      [0, 0.1],
      [1, 1]
    ]
    expect(isPanelModified(settings, "light")).toBe(true)
    expect(resetPanel(settings, "light").toneCurve).toEqual(createDefaultToneCurve())
    const applied = applyPartialSettings(createDefaultEditSettings(), {
      toneCurve: { lights: 40 } as never
    })
    expect(applied.toneCurve.lights).toBe(40)
    expect(applied.toneCurve.rgb).toEqual([
      [0, 0],
      [1, 1]
    ])
  })
})
