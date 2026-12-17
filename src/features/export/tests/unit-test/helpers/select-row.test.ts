/** Options for the export dialog's selects. */
import { describe, expect, it } from "bun:test"
import { optionsOf, translatedOptions } from "../../../helpers"

describe("select options", () => {
  it("lists a label per value, in the order given", () => {
    expect(optionsOf({ jpeg: "JPEG", png: "PNG" })).toEqual([
      { value: "jpeg", label: "JPEG" },
      { value: "png", label: "PNG" }
    ])
  })

  it("translates each label key with the given translate function", () => {
    const labels = { none: "export.sharpen.none", screen: "export.sharpen.screen" } as never
    expect(translatedOptions<"none" | "screen">(labels, key => `<${key}>`)).toEqual([
      { value: "none", label: "<export.sharpen.none>" },
      { value: "screen", label: "<export.sharpen.screen>" }
    ])
  })
})
