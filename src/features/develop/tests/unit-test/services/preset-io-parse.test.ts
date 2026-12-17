/** Reading and writing preset files: the RONA JSON format, bare arrays, single presets, .xmp and .lrtemplate. */
import { describe, expect, it } from "bun:test"
import { MAX_JSON_DEPTH } from "@/app/config"
import { createDefaultEditSettings } from "@/core/entities/edit-settings"
import { editSettingsToXmpString } from "@/core/entities/xmp"
import { makeImageRecord } from "@/test/factories"
import {
  parsePresetFile,
  parsePresetImport,
  serializePresets
} from "../../../components/presets/services/preset-io.service"

const preset = (over: Record<string, unknown> = {}) => ({ name: "Warm", settings: { exposure: 0.5 }, ...over })

describe("serializePresets", () => {
  it("writes the RONA wrapper that parsePresetFile reads back, with fresh ids and user category", () => {
    const text = serializePresets([
      {
        id: "old",
        name: "Warm",
        folder: "Looks",
        category: "user",
        createdAt: "2026-01-01T00:00:00.000Z",
        panels: ["light"],
        settings: { exposure: 0.5 }
      }
    ])
    expect(JSON.parse(text)).toMatchObject({ app: "RONA", type: "presets", version: "1.0.0" })
    const [back] = parsePresetFile(text)
    expect(back).toMatchObject({ name: "Warm", folder: "Looks", category: "user", panels: ["light"] })
    expect(back.id).not.toBe("old")
    expect(back.settings).toEqual({ exposure: 0.5 })
  })
})

describe("parsePresetFile", () => {
  it("accepts a bare array and a single preset object", () => {
    expect(parsePresetFile(JSON.stringify([preset(), preset({ name: "Cool" })])).map(p => p.name)).toEqual([
      "Warm",
      "Cool"
    ])
    expect(parsePresetFile(JSON.stringify(preset())).map(p => p.name)).toEqual(["Warm"])
  })

  it("trims the name and folder, defaults the folder to Imported, and derives the panels from the settings", () => {
    const [a, b] = parsePresetFile(
      JSON.stringify([preset({ name: "  Warm  ", folder: "  Mine " }), preset({ folder: "   " })])
    )
    expect(a).toMatchObject({ name: "Warm", folder: "Mine" })
    expect(b.folder).toBe("Imported")
    expect(a.panels).toContain("light")
  })

  it("keeps the declared valid panels and drops unknown ones, deriving them when none are valid", () => {
    const [kept, derived] = parsePresetFile(
      JSON.stringify([preset({ panels: ["color", "nonsense", 3] }), preset({ panels: ["nonsense"] })])
    )
    expect(kept.panels).toEqual(["color"])
    expect(derived.panels).toContain("light")
  })

  it("rejects a file nested deeper than the cap", () => {
    let nested: unknown = 1
    for (let i = 0; i < MAX_JSON_DEPTH + 2; i++) nested = { child: nested }
    expect(() => parsePresetFile(JSON.stringify([preset({ settings: nested })]))).toThrow(
      "Preset file is too deeply nested."
    )
  })

  it.each([
    ["not json", "File is not valid JSON."],
    ["5", "Invalid preset file: expected an object or an array of presets."],
    ["null", "Invalid preset file: expected an object or an array of presets."],
    [JSON.stringify({ presets: "x" }), 'Invalid preset file: "presets" is not an array.'],
    [JSON.stringify([]), "Preset file contains no presets."],
    [JSON.stringify({ presets: [] }), "Preset file contains no presets."],
    [JSON.stringify([5]), "Preset #1 is not an object."],
    [JSON.stringify([[1]]), "Preset #1 is not an object."],
    [JSON.stringify([preset(), { settings: {} }]), 'Preset #2 is missing a "name".'],
    [JSON.stringify([{ name: "  ", settings: {} }]), 'Preset #1 is missing a "name".'],
    [JSON.stringify([{ name: "Bad" }]), 'Preset "Bad" is missing a "settings" object.'],
    [JSON.stringify([{ name: "Bad", settings: [] }]), 'Preset "Bad" is missing a "settings" object.']
  ])("rejects %s", (text, message) => {
    expect(() => parsePresetFile(text)).toThrow(message)
  })
})

describe("parsePresetImport", () => {
  const xmp = (exposure: number) => {
    const settings = createDefaultEditSettings()
    settings.exposure = exposure
    return editSettingsToXmpString(makeImageRecord("x", { editSettings: settings }))
  }

  it("turns an .xmp sidecar into a preset named after the file", () => {
    const [p] = parsePresetImport("My Look.XMP", xmp(0.75))
    expect(p).toMatchObject({ name: "My Look", folder: "Imported", category: "user" })
    expect(p.settings.exposure).toBeCloseTo(0.75, 5)
    expect(p.panels).toContain("light")
  })

  it("rejects an .xmp without develop settings", () => {
    expect(() => parsePresetImport("empty.xmp", "<x:xmpmeta xmlns:x='adobe:ns:meta/'></x:xmpmeta>")).toThrow(
      "No camera-raw develop settings found in the XMP file."
    )
  })

  const lr = (title: string) => `s = {
	${title}
	value = {
		settings = {
			Exposure2012 = 0.33,
			Contrast2012 = 15,
		},
	},
}`

  it("reads a .lrtemplate by its title, or by the file name when it has none", () => {
    expect(
      parsePresetImport("a.lrtemplate", lr('title = ZSTR "$$$/UserPresets/Punchy=Punchy",'))[0]
    ).toMatchObject({
      name: "Punchy",
      folder: "Imported"
    })
    const [named] = parsePresetImport("Fallback.lrtemplate", lr(""))
    expect(named.name).toBe("Fallback")
    expect(named.settings.contrast).toBeCloseTo(15, 5)
    // A file name that is only an extension keeps the whole name.
    expect(parsePresetImport(".lrtemplate", lr(""))[0].name).toBe(".lrtemplate")
  })

  it("rejects a .lrtemplate without develop settings", () => {
    expect(() => parsePresetImport("a.lrtemplate", 'title = ZSTR "x"')).toThrow(
      "No develop settings found in the .lrtemplate preset."
    )
  })

  it("reads any other extension as RONA JSON", () => {
    expect(parsePresetImport("presets.json", JSON.stringify([preset()]))).toHaveLength(1)
    expect(parsePresetImport("noext", JSON.stringify(preset()))).toHaveLength(1)
  })
})
