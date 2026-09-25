import { describe, it, expect } from "vitest"
import {
  createDefaultEditSettings,
  isPanelModified,
  isSettingsModified,
  resetPanel,
  extractPanels,
  applyPartialSettings,
  settingsEqual
} from "@/shared/entities/edit-settings"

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
