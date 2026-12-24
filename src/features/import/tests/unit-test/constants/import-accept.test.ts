/** The file picker offers what the decoder can open: browser images, every RAW format, TIFF and HEIC. */
import { describe, expect, it } from "bun:test"
import { IMPORTABLE_EXTENSIONS } from "@/core/codecs/decode/constants"
import { ACCEPT } from "../../../constants/import.constants"

describe("import file picker filter", () => {
  const entries = ACCEPT.split(",")

  it("starts with every browser image and has no empty entries", () => {
    expect(entries[0]).toBe("image/*")
    expect(entries).not.toContain("")
  })

  it("lists exactly the extensions of the decoder's format table as dotted suffixes", () => {
    expect(entries.slice(1)).toEqual([...IMPORTABLE_EXTENSIONS].map(ext => `.${ext}`))
  })

  it("still offers TIFF and HEIC, which the browser does not always report as images", () => {
    expect(entries).toEqual(expect.arrayContaining([".tif", ".tiff", ".heic", ".heif"]))
  })
})
