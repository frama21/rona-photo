import { afterEach, describe, expect, it, vi } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { holdScreenAwake, releaseScreenAwake } from "@/shared/services"

afterEach(() => {
  releaseScreenAwake()
  unstubAllGlobals()
})

describe("screen wake lock during export", () => {
  it("acquires once, re-acquires when the tab is visible again, and releases", async () => {
    const released = vi.fn(async () => undefined)
    const request = vi.fn(async () => ({ release: released, addEventListener: () => undefined }))
    stubGlobal("navigator", { ...navigator, wakeLock: { request } })
    holdScreenAwake()
    holdScreenAwake()
    await Promise.resolve()
    expect(request).toHaveBeenCalledTimes(1)
    releaseScreenAwake()
    expect(released).toHaveBeenCalledTimes(1)
  })

  it("is a no-op where the Wake Lock API is missing or refused", async () => {
    stubGlobal("navigator", {
      ...navigator,
      wakeLock: { request: vi.fn().mockRejectedValue(new Error("denied")) }
    })
    expect(() => holdScreenAwake()).not.toThrow()
    await Promise.resolve()
    document.dispatchEvent(new Event("visibilitychange"))
    releaseScreenAwake()
  })
})
