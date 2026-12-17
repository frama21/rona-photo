/** The CPU fallback's colour steps the GPU-less preview and export rely on. */
import { describe, it, expect } from "bun:test"
import { applyAdjustmentsCPU } from "../../../helpers/cpu-renderer.helpers"
import { createDefaultEditSettings } from "../../../../entities/edit-settings/helpers/defaults.helpers"

const pixel = (r: number, g: number, b: number) => ({ data: new Uint8ClampedArray([r, g, b, 255]) }) as ImageData

describe("applyAdjustmentsCPU monochrome", () => {
  it("turns a colour into its luminance and keeps alpha", () => {
    const out = applyAdjustmentsCPU(pixel(200, 100, 50), { ...createDefaultEditSettings(), monochrome: true })
    const luma = Math.round(0.2126 * 200 + 0.7152 * 100 + 0.0722 * 50)
    expect([...out.data]).toEqual([luma, luma, luma, 255])
  })
})
