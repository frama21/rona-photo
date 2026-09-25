/** Export privacy defaults (SRS-NFR-017): location is copied verbatim only when explicitly allowed. */
import { describe, it, expect } from "vitest"
import type { ExportSettings } from "@/shared/entities/preset"
import { canCopyOriginalExif } from "../../services/export.service"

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
