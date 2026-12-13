import { describe, it, expect } from "vitest"
import { isSlowDevice } from "@/shared/helpers/device.helpers"

describe("isSlowDevice", () => {
  it("flags few cores or little memory", () => {
    expect(isSlowDevice({ hardwareConcurrency: 4 })).toBe(true)
    expect(isSlowDevice({ hardwareConcurrency: 12, deviceMemory: 4 })).toBe(true)
  })
  it("treats capable or unknown devices as fine", () => {
    expect(isSlowDevice({ hardwareConcurrency: 8, deviceMemory: 8 })).toBe(false)
    expect(isSlowDevice({})).toBe(false)
  })
})
