import { describe, it, expect } from "bun:test"
import { createDefaultEditSettings } from "../../../edit-settings/helpers/defaults.helpers"
import { hydrateEditSettings } from "../../../edit-settings/helpers/hydrate.helpers"
import { applyPartialSettings } from "../../../edit-settings/helpers/settings-utils.helpers"
import { clampEditSettings } from "../../../edit-settings/helpers/clamp-settings.helpers"

describe("clampEditSettings (SRS-FTR-002)", () => {
  it("leaves honest values alone, and is idempotent", () => {
    const s = createDefaultEditSettings()
    s.exposure = 1.5
    s.temp = 6500
    s.crop.rect = { x: 0.1, y: 0.2, width: 0.5, height: 0.5 }
    const copy = structuredClone(s)
    expect(clampEditSettings(s)).toEqual(copy)
    expect(clampEditSettings(clampEditSettings(s))).toEqual(copy)
  })

  it("pulls every out-of-range number back to its slider's range", () => {
    const s = createDefaultEditSettings()
    s.highlights = -99999
    s.temp = -500
    s.sharpening.amount = 1000
    s.sharpening.radius = 0
    s.hsl.red.hue = 400
    s.colorGrading.shadows.hue = 900
    s.crop.angle = 200
    s.geometry.scale = 9
    const c = clampEditSettings(s)
    expect(c.highlights).toBe(-100)
    expect(c.temp).toBe(2000)
    expect(c.sharpening.amount).toBe(150)
    expect(c.sharpening.radius).toBe(0.5)
    expect(c.hsl.red.hue).toBe(100)
    expect(c.colorGrading.shadows.hue).toBe(360)
    expect(c.crop.angle).toBe(45)
    expect(c.geometry.scale).toBe(50)
  })

  it("keeps a crop rect inside the image with a positive size", () => {
    const s = createDefaultEditSettings()
    s.crop.rect = { x: -4, y: 0.9, width: 50, height: -1 }
    const { x, y, width, height } = clampEditSettings(s).crop.rect
    expect(width).toBe(1)
    expect(height).toBe(0.02)
    expect(x).toBe(0)
    expect(y).toBeCloseTo(0.9)
    expect(x + width).toBeLessThanOrEqual(1)
    expect(y + height).toBeLessThanOrEqual(1)
  })

  it("is applied at every entry: stored settings and partial presets", () => {
    expect(hydrateEditSettings({ contrast: 5000 }).contrast).toBe(100)
    expect(applyPartialSettings(createDefaultEditSettings(), { exposure: -77 }).exposure).toBe(-5)
  })
})
