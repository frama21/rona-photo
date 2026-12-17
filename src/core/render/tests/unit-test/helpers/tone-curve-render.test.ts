import { describe, it, expect } from "bun:test"
import { createDefaultEditSettings } from "../../../../entities/edit-settings/helpers/defaults.helpers"
import { applyAdjustmentsCPU } from "../../../helpers/cpu-renderer.helpers"

describe("toneCurveTable", () => {
  it("bends the CPU render", () => {
    const settings = createDefaultEditSettings()
    settings.toneCurve.rgb = [
      [0, 1],
      [1, 1]
    ]
    const img = { data: new Uint8ClampedArray([10, 128, 200, 255]), width: 1, height: 1 } as ImageData
    applyAdjustmentsCPU(img, settings)
    expect([...img.data.slice(0, 3)]).toEqual([255, 255, 255])
  })
})
