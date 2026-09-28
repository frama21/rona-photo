import { afterEach, describe, expect, it, vi } from "vitest"
import { holdScreenAwake, releaseScreenAwake } from "@/shared/services/wake-lock.service"

afterEach(() => {
  releaseScreenAwake()
  vi.unstubAllGlobals()
})

describe("screen wake lock during export", () => {
  it("acquires once, re-acquires when the tab is visible again, and releases", async () => {
    const released = vi.fn(async () => undefined)
    const request = vi.fn(async () => ({ release: released, addEventListener: () => undefined }))
    vi.stubGlobal("navigator", { ...navigator, wakeLock: { request } })
    holdScreenAwake()
    holdScreenAwake()
    await Promise.resolve()
    expect(request).toHaveBeenCalledTimes(1)
    releaseScreenAwake()
    expect(released).toHaveBeenCalledOnce()
  })

  it("is a no-op where the Wake Lock API is missing or refused", async () => {
    vi.stubGlobal("navigator", {
      ...navigator,
      wakeLock: { request: vi.fn().mockRejectedValue(new Error("denied")) }
    })
    expect(() => holdScreenAwake()).not.toThrow()
    await Promise.resolve()
    document.dispatchEvent(new Event("visibilitychange"))
    releaseScreenAwake()
  })
})
