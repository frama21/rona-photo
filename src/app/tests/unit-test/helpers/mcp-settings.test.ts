/** What an AI agent may put in `set_adjustments`: only keys that exist, with values of the kind the photo's own have. */
import { describe, expect, it } from "bun:test"
import { createDefaultEditSettings } from "@/core/entities/edit-settings"
import { checkSettingsPatch } from "../../../services/mcp-bridge/helpers/mcp-settings.helpers"

const check = (patch: Record<string, unknown>) => checkSettingsPatch(createDefaultEditSettings(), patch)

describe("checkSettingsPatch", () => {
  it("takes a list for a list setting and nothing else", () => {
    const points = [
      { x: 0, y: 0 },
      { x: 1, y: 1 }
    ]
    expect(check({ retouch: [] })).toEqual({ ok: true, value: { retouch: [] } })
    expect(check({ toneCurve: { rgb: points } })).toMatchObject({
      ok: true,
      value: { toneCurve: { rgb: points } }
    })
    expect(check({ retouch: 5 })).toEqual({ ok: false, message: '"retouch" must be a list' })
    expect(check({ toneCurve: { rgb: "steep" } })).toEqual({
      ok: false,
      message: '"toneCurve.rgb" must be a list'
    })
  })

  it("refuses settings that have no value to compare with and need the app", () => {
    expect(check({ lut: { fileName: "warm.cube" } })).toEqual({
      ok: false,
      message: '"lut.fileName" cannot be set here (use the app)'
    })
  })

  it("takes a string or a boolean where the setting is one, and names the kind it wanted otherwise", () => {
    expect(check({ geometry: { upright: "auto" }, monochrome: true })).toMatchObject({
      ok: true,
      value: { geometry: { upright: "auto" }, monochrome: true }
    })
    expect(check({ monochrome: "yes" })).toEqual({ ok: false, message: '"monochrome" must be a boolean' })
    expect(check({ geometry: { upright: 3 } })).toEqual({
      ok: false,
      message: '"geometry.upright" must be a string'
    })
  })
})
