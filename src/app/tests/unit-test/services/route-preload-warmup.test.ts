/** Preloading the project screens: when they count as loaded, and the idle warm-up that respects Data Saver. */
import { afterEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"

const routePreload = vi.fn<() => Promise<unknown>>(async () => undefined)
await mockModule("@/app/router/constants/routes.constants", () => ({
  ROUTES: [{ path: "/library", preload: () => routePreload() }, { path: "/about" }]
}))
await mockModule("@/app/router/layouts/AppShell", () => ({ AppShell: () => null }))

import {
  preloadRoutes,
  routesLoaded,
  warmRoutesWhenIdle,
  watchPreloadIntent
} from "../../../router/services/route-preload.service"

afterEach(() => {
  unstubAllGlobals()
  routePreload.mockReset()
  routePreload.mockImplementation(async () => undefined)
})

describe("preloadRoutes", () => {
  it("counts the screens as loaded only when every chunk came in", async () => {
    expect(routesLoaded()).toBe(false)
    routePreload.mockRejectedValueOnce(new Error("offline"))
    await preloadRoutes()
    expect(routesLoaded()).toBe(false) // a failure is ignored, not thrown: the real navigation retries
    await preloadRoutes()
    expect(routePreload).toHaveBeenCalledTimes(2)
    expect(routesLoaded()).toBe(true)
  })

  it("is started by hovering something that leads to the routes", () => {
    const stop = watchPreloadIntent()
    document.body.innerHTML = `<a data-preload="routes" id="go">open</a>`
    document.getElementById("go")!.dispatchEvent(new Event("focusin", { bubbles: true }))
    stop()
    expect(routePreload).toHaveBeenCalledTimes(1)
  })
})

describe("warmRoutesWhenIdle", () => {
  /** A browser with idle callbacks; `run()` is the browser getting idle. */
  function idleBrowser(hints: object) {
    const queue: Array<() => void> = []
    const cancelled: number[] = []
    stubGlobal("navigator", hints)
    stubGlobal("requestIdleCallback", (fn: () => void) => queue.push(fn))
    stubGlobal("cancelIdleCallback", (id: number) => void cancelled.push(id))
    return { queue, cancelled, run: () => queue.splice(0).forEach(fn => fn()) }
  }

  it("fetches the screens once the browser is idle, and can be cancelled", () => {
    const browser = idleBrowser({ hardwareConcurrency: 8, deviceMemory: 8 })
    const cancel = warmRoutesWhenIdle()
    expect(routePreload).not.toHaveBeenCalled()
    browser.run()
    expect(routePreload).toHaveBeenCalledTimes(1)
    cancel()
    expect(browser.cancelled).toEqual([1])
  })

  it.each([
    ["Data Saver", { connection: { saveData: true }, hardwareConcurrency: 8, deviceMemory: 8 }],
    ["a low-end device", { hardwareConcurrency: 2, deviceMemory: 8 }]
  ])("does nothing on %s", (_why, hints) => {
    const browser = idleBrowser(hints)
    const cancel = warmRoutesWhenIdle()
    cancel()
    expect(browser.queue).toEqual([])
    expect(browser.cancelled).toEqual([])
  })
})
