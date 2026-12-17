import { describe, it, expect } from "bun:test"
import { parseGetPhoto, parseListPhotos, parseSetMarks } from "../../../mcp-bridge/helpers/mcp-params.helpers"

describe("untrusted MCP params", () => {
  it("rejects a keyword that is not a short string", () => {
    for (const keyword of [5, "k".repeat(201)])
      expect(parseListPhotos({ keyword })).toEqual({ ok: false, message: "keyword must be a string" })
    expect(parseListPhotos({ keyword: "bali" })).toMatchObject({ ok: true, value: { keyword: "bali" } })
  })

  it("rejects an unknown flag in set_marks", () => {
    expect(parseSetMarks({ photos: ["a"], flag: "maybe" })).toMatchObject({
      ok: false,
      message: "flag must be pick, reject or none"
    })
    expect(parseSetMarks({ photos: ["a"], flag: "reject" })).toMatchObject({ ok: true, value: { flag: "reject" } })
  })

  it("takes a photo id or path of a sane length and nothing else in get_photo", () => {
    expect(parseGetPhoto({ photo: "a.jpg" })).toEqual({ ok: true, value: { photo: "a.jpg" } })
    for (const photo of [undefined, 3, "", "p".repeat(1025)])
      expect(parseGetPhoto({ photo })).toEqual({ ok: false, message: "photo must be a photo id or a path" })
  })
})
