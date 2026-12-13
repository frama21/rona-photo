/** Output size rules of the export dialog's Resize option (PRD FR-EXP-002). */
import { describe, it, expect } from "vitest"
import type { ExportSettings } from "@/shared/entities/preset"
import { targetDimensions } from "../../export/helpers/export-dimensions.helpers"

const s = (resizeMode: ExportSettings["resizeMode"], resizeValue = 0) =>
  ({ resizeMode, resizeValue }) as ExportSettings
const dims = (w: number, h: number, mode: ExportSettings["resizeMode"], value?: number) =>
  targetDimensions(w, h, s(mode, value))

describe("targetDimensions", () => {
  it("original keeps the crop size", () => {
    expect(dims(6000, 4000, "original")).toEqual({ width: 6000, height: 4000 })
  })

  it("long/short edge fit the requested edge, keeping the aspect, for landscape and portrait", () => {
    expect(dims(6000, 4000, "long-edge", 2000)).toEqual({ width: 2000, height: 1333 })
    expect(dims(4000, 6000, "long-edge", 2000)).toEqual({ width: 1333, height: 2000 })
    expect(dims(6000, 4000, "short-edge", 1000)).toEqual({ width: 1500, height: 1000 })
    expect(dims(4000, 6000, "short-edge", 1000)).toEqual({ width: 1000, height: 1500 })
  })

  it("width and height fix one side", () => {
    expect(dims(6000, 4000, "width", 3000)).toEqual({ width: 3000, height: 2000 })
    expect(dims(6000, 4000, "height", 1000)).toEqual({ width: 1500, height: 1000 })
  })

  it("never upscales, except in megapixels mode", () => {
    expect(dims(1000, 500, "long-edge", 4000)).toEqual({ width: 1000, height: 500 })
    expect(dims(1000, 1000, "megapixels", 400)).toEqual({ width: 2000, height: 2000 })
  })

  it("megapixels targets the pixel count (value is MP x 100) and keeps the aspect", () => {
    const r = dims(6000, 4000, "megapixels", 600) // 6.0 MP
    expect(r.width * r.height).toBeGreaterThan(5_950_000)
    expect(r.width * r.height).toBeLessThan(6_050_000)
    expect(Math.abs(r.width / r.height - 1.5)).toBeLessThan(0.01)
  })

  it("clamps tiny targets to 16 px and never returns zero", () => {
    expect(dims(6000, 4000, "long-edge", 1).width).toBe(16)
    expect(dims(1, 1, "original")).toEqual({ width: 1, height: 1 })
  })
})
