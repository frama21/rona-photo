import { describe, it, expect } from "bun:test"
import {
  countModifiedPanels,
  isPanelModified,
  isSettingsModified,
  resetPanel,
  extractPanels,
  applyPartialSettings,
  settingsEqual
} from "../../../edit-settings/helpers/settings-utils.helpers"
import { createDefaultEditSettings } from "../../../edit-settings/helpers/defaults.helpers"

describe("settings utils", () => {
  it("detects modified panels", () => {
    const s = createDefaultEditSettings()
    expect(isSettingsModified(s)).toBe(false)
    expect(isPanelModified(s, "light")).toBe(false)
    s.exposure = 0.5
    expect(isPanelModified(s, "light")).toBe(true)
    expect(isPanelModified(s, "color")).toBe(false)
    expect(isSettingsModified(s)).toBe(true)
  })

  it("resets a single panel without touching others", () => {
    const s = createDefaultEditSettings()
    s.exposure = 1
    s.saturation = 40
    const next = resetPanel(s, "light")
    expect(next.exposure).toBe(0)
    expect(next.saturation).toBe(40)
    // original untouched (immutability)
    expect(s.exposure).toBe(1)
  })

  it("extracts only requested panels", () => {
    const s = createDefaultEditSettings()
    s.exposure = 0.7
    s.temp = 7000
    s.clarity = 25
    const partial = extractPanels(s, ["light", "color"])
    expect(partial.exposure).toBe(0.7)
    expect(partial.temp).toBe(7000)
    expect("clarity" in partial).toBe(false)
  })

  it("applies partial settings on top of existing", () => {
    const base = createDefaultEditSettings()
    base.contrast = 10
    const result = applyPartialSettings(base, { exposure: 0.3, contrast: 50 })
    expect(result.exposure).toBe(0.3)
    expect(result.contrast).toBe(50)
    expect(base.contrast).toBe(10)
  })

  it("settingsEqual compares deeply", () => {
    const a = createDefaultEditSettings()
    const b = createDefaultEditSettings()
    expect(settingsEqual(a, b)).toBe(true)
    b.hsl.red.sat = 5
    expect(settingsEqual(a, b)).toBe(false)
  })
})

describe("countModifiedPanels", () => {
  it("counts panels that differ from their defaults, from the saved settings alone", () => {
    const s = createDefaultEditSettings()
    expect(countModifiedPanels(s)).toBe(0)
    s.exposure = 0.06
    expect(countModifiedPanels(s)).toBe(1)
    s.contrast = 10 // same panel (Light)
    expect(countModifiedPanels(s)).toBe(1)
    s.saturation = 5 // Color
    expect(countModifiedPanels(s)).toBe(2)
  })
})

describe("photo match (ADR-0032)", () => {
  const match = {
    curve: { contrast: 1.2, pivot: 0.6, white: 1.2 },
    saturation: 1.05,
    sectors: [{ center: 120, width: 40, hueShift: 3, saturation: 1.1 }]
  }
  const matched = () => {
    const s = createDefaultEditSettings()
    s.cameraProfile.match = match
    return s
  }

  it("is part of the default look, not an edit", () => {
    expect(isSettingsModified(matched())).toBe(false)
    expect(countModifiedPanels(matched())).toBe(0)
  })

  it("still counts a real change next to it", () => {
    const s = matched()
    s.cameraProfile.id = "rona-neutral"
    expect(isSettingsModified(s)).toBe(true)
  })

  it("is not copied to another photo by a preset, sync or paste", () => {
    const copied = extractPanels(matched(), ["light"])
    expect(copied.cameraProfile).toEqual({ id: "rona-color", amount: 100 })
  })

  it("survives Reset Light: the profile choice resets, the photo's camera look stays", () => {
    const s = matched()
    s.cameraProfile = { id: "rona-neutral", amount: 60, match }
    s.exposure = 1
    const reset = resetPanel(s, "light")
    expect(reset.exposure).toBe(0)
    expect(reset.cameraProfile).toEqual({ id: "rona-color", amount: 100, match })
  })

  it("stays the target's own through a preset, sync or paste, and a foreign one never lands", () => {
    const target = matched()
    const fromPreset = applyPartialSettings(target, {
      cameraProfile: { id: "rona-neutral", amount: 80 },
      exposure: 1
    })
    expect(fromPreset.cameraProfile).toEqual({ id: "rona-neutral", amount: 80, match })
    const foreign = { ...match, saturation: 1.5 }
    const unmatched = createDefaultEditSettings()
    const pasted = applyPartialSettings(unmatched, {
      cameraProfile: { id: "rona-color", amount: 100, match: foreign }
    })
    expect(pasted.cameraProfile.match).toBeUndefined()
  })
})

describe("a preset saved before a field existed", () => {
  it("gets the missing nested field from the defaults (colorGrading.global), keeping what it has", () => {
    const old = {
      colorGrading: {
        shadows: { hue: 200, sat: 20, lum: 0 },
        midtones: { hue: 0, sat: 0, lum: 0 },
        highlights: { hue: 40, sat: 10, lum: 0 },
        blending: 60,
        balance: 5
      }
    } as unknown as Parameters<typeof applyPartialSettings>[1]
    const next = applyPartialSettings(createDefaultEditSettings(), old)
    expect(next.colorGrading.global).toEqual({ hue: 0, sat: 0, lum: 0 })
    expect(next.colorGrading.shadows.hue).toBe(200)
    expect(next.colorGrading.blending).toBe(60)
  })
})
