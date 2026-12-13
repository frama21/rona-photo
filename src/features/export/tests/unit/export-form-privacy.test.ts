/** Whether the export dialog must warn about location before including it (SRS-NFR-017). */
import { describe, it, expect } from "vitest"
import type { ImageRecord } from "@/shared/entities/image-record"
import { anyRecordHasLocation, recordHasLocation } from "../../helpers/export-form.helpers"

const record = (over: Partial<Pick<ImageRecord, "metadata" | "exif">> = {}) =>
  ({ metadata: {}, exif: {}, ...over }) as Pick<ImageRecord, "metadata" | "exif">

describe("recordHasLocation", () => {
  it("reads the camera's GPS reading", () => {
    expect(recordHasLocation(record({ exif: { gps: { lat: 1, lng: 2 } } }))).toBe(true)
  })

  it("prefers a manual metadata override over the camera reading", () => {
    const r = record({ exif: { gps: { lat: 1, lng: 2 } }, metadata: { location: { lat: 3, lng: 4 } } })
    expect(recordHasLocation(r)).toBe(true)
  })

  it("is false with neither", () => {
    expect(recordHasLocation(record())).toBe(false)
  })
})

describe("anyRecordHasLocation", () => {
  it("is true when at least one record in the batch has location", () => {
    expect(anyRecordHasLocation([record(), record({ exif: { gps: { lat: 1, lng: 2 } } })])).toBe(true)
  })

  it("is false for an empty batch or one with no location anywhere", () => {
    expect(anyRecordHasLocation([])).toBe(false)
    expect(anyRecordHasLocation([record(), record()])).toBe(false)
  })
})
