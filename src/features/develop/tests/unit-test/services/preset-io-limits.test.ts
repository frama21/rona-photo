/** Size/depth caps enforced before parsing preset import files (SRS-NFR-018). */
import { describe, it, expect } from "bun:test"
import { parsePresetFile, parsePresetImport } from "../../../components/presets/services/preset-io.service"

describe("preset import size/depth caps", () => {
  it("rejects an oversized preset JSON file before parsing it", () => {
    const huge = JSON.stringify({ presets: [{ name: "x", settings: {} }] }) + " ".repeat(6 * 1024 * 1024)
    expect(() => parsePresetFile(huge)).toThrow(/too large/)
  })

  it("rejects a preset JSON deeper than the cap", () => {
    let nested: unknown = 1
    for (let i = 0; i < 20; i++) nested = { child: nested }
    const text = JSON.stringify({ presets: [{ name: "x", settings: nested }] })
    expect(() => parsePresetFile(text)).toThrow(/deeply nested/)
  })

  it("rejects an oversized .xmp or .lrtemplate import", () => {
    const huge = "x".repeat(2 * 1024 * 1024)
    expect(() => parsePresetImport("a.xmp", huge)).toThrow(/too large/)
    expect(() => parsePresetImport("a.lrtemplate", huge)).toThrow(/too large/)
  })

  it("still accepts an ordinary preset file", () => {
    const text = JSON.stringify({ presets: [{ name: "My Preset", settings: { exposure: 0.5 } }] })
    expect(parsePresetFile(text)).toHaveLength(1)
  })
})
