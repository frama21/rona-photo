/** The project saver is wired once per tab and writes a pending save when the page is left or hidden. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGetter, unstubAllGlobals } from "@/test/globals"

const flushProjectSave = vi.fn()
const unsubscribe = vi.fn()
const startPersistence = vi.fn(() => unsubscribe)
await mockModule("@/app/stores/persistence", () => ({ flushProjectSave, startPersistence }))

import { wirePersistence } from "@/shared/services/catalog/services/persistence-wiring.service"

let stop: () => void
beforeEach(() => {
  vi.clearAllMocks()
  stop = wirePersistence()
})
afterEach(() => {
  stop()
  unstubAllGlobals()
})

describe("wirePersistence", () => {
  it("starts saving once, however often it is called", () => {
    expect(wirePersistence()).toBe(stop)
    expect(startPersistence).toHaveBeenCalledTimes(1)
  })

  it("writes a pending save when the tab closes or is hidden by the browser", () => {
    window.dispatchEvent(new Event("beforeunload"))
    window.dispatchEvent(new Event("pagehide"))
    expect(flushProjectSave).toHaveBeenCalledTimes(2)
  })

  it("writes a pending save when the page turns hidden, not when it turns visible", () => {
    stubGetter(document, "visibilityState", () => "visible")
    document.dispatchEvent(new Event("visibilitychange"))
    expect(flushProjectSave).not.toHaveBeenCalled()
    stubGetter(document, "visibilityState", () => "hidden")
    document.dispatchEvent(new Event("visibilitychange"))
    expect(flushProjectSave).toHaveBeenCalledTimes(1)
  })

  it("stops listening and saving when stopped, and can be started again", () => {
    stop()
    expect(unsubscribe).toHaveBeenCalledTimes(1)
    window.dispatchEvent(new Event("pagehide"))
    expect(flushProjectSave).not.toHaveBeenCalled()
    stop = wirePersistence()
    expect(startPersistence).toHaveBeenCalledTimes(2)
  })
})
