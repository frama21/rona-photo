import { describe, it, expect } from "bun:test"
import { toBoolean, unescapeXml } from "../../../xmp/helpers/xml.helpers"

describe("XMP text values", () => {
  it("decodes hex and decimal character references, without decoding an escaped one twice", () => {
    expect(unescapeXml("&#x41;&#x1F4F7;&#233;&amp;#65;")).toBe("A\u{1F4F7}é&#65;")
  })

  it("reads True and False in any case, and nothing else", () => {
    expect(toBoolean(" TRUE ")).toBe(true)
    expect(toBoolean("false")).toBe(false)
    expect(toBoolean("1")).toBeUndefined()
    expect(toBoolean(undefined)).toBeUndefined()
  })
})
