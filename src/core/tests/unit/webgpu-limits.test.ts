import { describe, expect, it } from "vitest"
import { webgpuRequiredLimits } from "@/core/render/helpers/webgpu-limits.helpers"

describe("webgpuRequiredLimits", () => {
  it("requests the adapter's limits instead of the defaults", () => {
    expect(
      webgpuRequiredLimits({
        maxBufferSize: 1 << 30,
        maxStorageBufferBindingSize: 1 << 29,
        maxTextureDimension2D: 16384
      })
    ).toEqual({ maxBufferSize: 1 << 30, maxStorageBufferBindingSize: 1 << 29, maxTextureDimension2D: 16384 })
  })
  it("drops missing or invalid values", () => {
    expect(webgpuRequiredLimits({ maxBufferSize: 0 })).toEqual({})
  })
})
