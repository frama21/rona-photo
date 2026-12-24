/** The one format table: which extensions RONA imports, and which of them LibRaw decodes. */
import { describe, expect, it } from "bun:test"
import { IMPORTABLE_EXTENSIONS, RAW_EXTENSIONS } from "@/core/codecs/decode/constants"

describe("format table", () => {
  it.each(["jfif", "hif", "jxl", "jp2", "j2k", "j2c"])("imports .%s as a non-RAW image", ext => {
    expect(IMPORTABLE_EXTENSIONS.has(ext)).toBe(true)
    expect(RAW_EXTENSIONS.has(ext)).toBe(false)
  })

  // JPX (ISO 15444-2) extensions: not plain JPEG 2000.
  it.each(["jpf", "jpx"])("leaves out .%s", ext => {
    expect(IMPORTABLE_EXTENSIONS.has(ext)).toBe(false)
  })

  it("imports every RAW extension", () => {
    for (const ext of RAW_EXTENSIONS) expect(IMPORTABLE_EXTENSIONS.has(ext)).toBe(true)
  })
})
