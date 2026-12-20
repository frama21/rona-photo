import { describe, expect, it } from "bun:test"
import { COLOR_LABELS, isColorLabel, isPresetLabel, labelFilterKey, toColorLabel } from "../../../image-record"
import { catalogStatus } from "../../../catalog/helpers/catalog.helpers"

describe("colour labels", () => {
  it("keeps the five presets as the swatch list", () => {
    expect(COLOR_LABELS).toEqual(["red", "yellow", "green", "blue", "purple"])
  })

  it("tells a preset from a real label", () => {
    expect(isPresetLabel("red")).toBe(true)
    expect([isPresetLabel("#14b8a6"), isPresetLabel("none"), isPresetLabel(3)]).toEqual([false, false, false])
    expect(isColorLabel("red")).toBe(true)
    expect(isColorLabel("#14b8a6")).toBe(true)
    for (const v of ["none", "#14B8A6", "#abc", "#14b8a6ff", "pink", "", null, 1, {}])
      expect(isColorLabel(v)).toBe(false)
  })

  it("drops anything that is not a real label to none", () => {
    expect(toColorLabel("blue")).toBe("blue")
    expect(toColorLabel("#14b8a6")).toBe("#14b8a6")
    for (const v of ["#14B8A6", "red;x", undefined, null, 5, "none"]) expect(toColorLabel(v)).toBe("none")
  })

  it("filters every hex colour as `custom`", () => {
    expect(labelFilterKey("#14b8a6")).toBe("custom")
    expect([labelFilterKey("none"), labelFilterKey("purple")]).toEqual(["none", "purple"])
  })

  it("refuses a malformed hex in a catalogue entry", () => {
    const file = { path: "a.jpg", size: 1, mtime: 1, fp: "1:a:b:c", rating: 0, flag: null, keywords: [] }
    const text = (colorLabel: unknown) =>
      JSON.stringify({
        app: "creative-suite",
        schemaVersion: 2,
        revision: 1,
        updatedAt: "t",
        writer: { app: "rona-photo", version: "1" },
        files: { f: { ...file, colorLabel } },
        collections: [],
        ext: {}
      })
    expect(catalogStatus(text("#14b8a6"))).toBe("valid")
    for (const bad of ["#14B8A6", "#abc", "#14b8a6ff", "pink"]) expect(catalogStatus(text(bad))).toBe("corrupt")
  })
})
