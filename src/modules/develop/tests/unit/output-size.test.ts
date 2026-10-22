import { describe, it, expect } from "vitest"
import { sizeForImage } from "../../pipeline/helpers/output-size.helper"

describe("sizeForImage", () => {
  const a = { width: 1200, height: 800, id: "a" }
  it("uses the reported size for the photo it was reported for", () => {
    expect(sizeForImage(a, "a")).toBe(a)
  })
  it("ignores the previous photo's size once another photo is open (no stretched frame), and when none is", () => {
    expect(sizeForImage(a, "b")).toEqual({ width: 0, height: 0 })
    expect(sizeForImage(a, null)).toEqual({ width: 0, height: 0 })
  })
})
