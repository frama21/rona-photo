/** Export privacy defaults (SRS-NFR-017): location is copied verbatim only when explicitly allowed. */
import { describe, it, expect } from "bun:test"
import type { ImageRecord } from "../../../../entities/image-record/types"
import type { ExportSettings } from "../../../../entities/preset/types"
import { buildFileName } from "../../../helpers/export-file-name.helpers"
import { canCopyOriginalExif } from "../../../helpers/export-job.helpers"

const s = (over: Partial<ExportSettings> = {}) =>
  ({ format: "jpeg", metadata: "all", includeLocation: true, ...over }) as ExportSettings

describe("canCopyOriginalExif", () => {
  it("only allows the verbatim copy for JPEG source, JPEG target, 'all' metadata and includeLocation on", () => {
    expect(canCopyOriginalExif(s(), "image/jpeg")).toBe(true)
  })

  it("refuses when includeLocation is off — the default (SRS-NFR-017) — even though everything else matches", () => {
    expect(canCopyOriginalExif(s({ includeLocation: false }), "image/jpeg")).toBe(false)
  })

  it("refuses for a non-'all' metadata mode, a non-JPEG target, or a non-JPEG source", () => {
    expect(canCopyOriginalExif(s({ metadata: "copyright" }), "image/jpeg")).toBe(false)
    expect(canCopyOriginalExif(s({ metadata: "none" }), "image/jpeg")).toBe(false)
    expect(canCopyOriginalExif(s({ format: "png" }), "image/jpeg")).toBe(false)
    expect(canCopyOriginalExif(s(), "image/x-canon-cr2")).toBe(false)
  })
})

describe("buildFileName", () => {
  const img = (fileName: string) => ({ fileName }) as ImageRecord
  it("never yields a path, whatever the (untrusted) photo name or template holds", () => {
    expect(buildFileName("{OriginalName}", img("../../evil.jpg"), 1, "jpeg")).toBe(
      ".._.._evil.jpeg".replace("jpeg", "jpg")
    )
    expect(buildFileName("{OriginalName}-edit", img("a/b.jpg"), 1, "jpeg")).toBe("a_b-edit.jpg")
    expect(buildFileName("..", img("a.jpg"), 1, "jpeg")).toBe("_.jpg")
    for (const t of ["x/{OriginalName}", "{OriginalName}\\y"])
      expect(buildFileName(t, img("a.jpg"), 1, "jpeg")).not.toMatch(/[\\/]/)
  })
})
