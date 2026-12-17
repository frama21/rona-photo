/** draftDimensions: half size while dragging, floor of 960 px on the long edge, unchanged for small canvases. */
import { describe, it, expect } from "bun:test"
import { draftDimensions } from "../../../helpers/draft-dimensions.helpers"

describe("draftDimensions", () => {
  it("keeps a canvas of 1280 px or less", () => {
    expect(draftDimensions({ width: 1280, height: 720 })).toEqual({ width: 1280, height: 720 })
    expect(draftDimensions({ width: 600, height: 1200 })).toEqual({ width: 600, height: 1200 })
  })
  it("never goes below 960 on the long edge", () => {
    expect(draftDimensions({ width: 1920, height: 1080 })).toEqual({ width: 960, height: 540 })
    expect(draftDimensions({ width: 1300, height: 1000 })).toEqual({ width: 960, height: 738 })
  })
  it("halves larger canvases", () => {
    expect(draftDimensions({ width: 3840, height: 2160 })).toEqual({ width: 1920, height: 1080 })
  })
  it("rounds odd sizes to whole pixels of at least 1", () => {
    expect(draftDimensions({ width: 3001, height: 1999 })).toEqual({ width: 1501, height: 1000 })
    expect(draftDimensions({ width: 5000, height: 1 })).toEqual({ width: 2500, height: 1 })
  })
})
