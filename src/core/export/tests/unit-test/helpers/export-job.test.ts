import { describe, expect, it } from "bun:test"
import { canCopyOriginalExif, exifSourceFor, sourceFormatFor } from "../../../helpers/export-job.helpers"
import type { ExportSettings } from "../../../../entities/preset/types/preset.types"
import { makeImageRecord } from "../../../../../test/factories"

const settings = (metadata: string, includeLocation = true) =>
  ({ format: "jpeg", metadata, includeLocation }) as unknown as ExportSettings

describe("export job choices", () => {
  it("copies the original Exif only for JPEG → JPEG, All, with location", () => {
    expect(canCopyOriginalExif(settings("all"), "image/jpeg")).toBe(true)
    expect(canCopyOriginalExif(settings("all", false), "image/jpeg")).toBe(false)
    expect(canCopyOriginalExif(settings("copyright"), "image/jpeg")).toBe(false)
    expect(canCopyOriginalExif(settings("all"), "image/png")).toBe(false)
    expect(canCopyOriginalExif({ ...settings("all"), format: "png" }, "image/jpeg")).toBe(false)
  })

  it("decodes a preview as a plain image even for a RAW or enhanced photo", () => {
    const raw = makeImageRecord("a", { isRaw: true })
    expect(sourceFormatFor(raw, true)).toBe("raw")
    expect(sourceFormatFor(raw, false)).toBe("image")
    expect(sourceFormatFor({ ...raw, enhanced: {} as never }, true)).toBe("enhanced-dng")
  })

  it("writes no metadata for 'none', and only the chosen mode otherwise", () => {
    const image = makeImageRecord("a")
    expect(exifSourceFor(image, settings("none"))).toBeNull()
    expect(exifSourceFor(image, settings("copyright"))).toMatchObject({ mode: "copyright" })
    expect(exifSourceFor(image, settings("camera", false))).toMatchObject({ mode: "all", includeLocation: false })
  })
})
