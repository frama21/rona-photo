import { afterEach, describe, expect, it, vi } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { resetModules } from "@/test/modules"

afterEach(() => unstubAllGlobals())

/** A battery whose level and charging state the test moves, firing the change events like the browser. */
function fakeBattery(level: number, charging: boolean) {
  const listeners = new Map<string, () => void>()
  const battery = {
    level,
    charging,
    addEventListener: (type: string, fn: () => void) => void listeners.set(type, fn)
  }
  return { battery, fire: (type: string) => listeners.get(type)?.() }
}

/** A fresh copy of the service: it keeps its watch state in module variables. */
async function freshService() {
  resetModules()
  return await import("@/shared/services/battery.service")
}

describe("isBatteryLow", () => {
  it("is false until the battery has answered, then follows level and charging changes", async () => {
    const { battery, fire } = fakeBattery(0.1, false)
    const getBattery = vi.fn(async () => battery)
    stubGlobal("navigator", { ...navigator, getBattery })
    const { isBatteryLow } = await freshService()

    expect(isBatteryLow()).toBe(false)
    await Promise.resolve()
    await Promise.resolve()
    expect(isBatteryLow()).toBe(true)
    expect(getBattery).toHaveBeenCalledTimes(1) // it watches once, later reads are synchronous

    battery.charging = true
    fire("chargingchange")
    expect(isBatteryLow()).toBe(false)
    battery.charging = false
    battery.level = 0.8
    fire("levelchange")
    expect(isBatteryLow()).toBe(false)
    battery.level = 0.15
    fire("levelchange")
    expect(isBatteryLow()).toBe(true)
  })

  it("is not low at a healthy level even when unplugged", async () => {
    const { battery } = fakeBattery(0.5, false)
    stubGlobal("navigator", { ...navigator, getBattery: async () => battery })
    const { isBatteryLow } = await freshService()
    isBatteryLow()
    await Promise.resolve()
    await Promise.resolve()
    expect(isBatteryLow()).toBe(false)
  })

  it("stays false where the Battery API is missing or refuses", async () => {
    stubGlobal("navigator", { ...navigator, getBattery: undefined })
    expect((await freshService()).isBatteryLow()).toBe(false)

    stubGlobal("navigator", {
      ...navigator,
      getBattery: async () => {
        throw new Error("denied")
      }
    })
    const { isBatteryLow } = await freshService()
    expect(isBatteryLow()).toBe(false)
    await Promise.resolve()
    await Promise.resolve()
    expect(isBatteryLow()).toBe(false)
  })
})
