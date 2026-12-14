import { describe, it, expect, vi, beforeEach } from "vitest"

const { preload, other } = vi.hoisted(() => ({
  preload: vi.fn(() => Promise.resolve()),
  other: vi.fn(() => Promise.resolve())
}))
vi.mock("@/app/modals/constants/modal-host.constants", () => ({
  MODALS: [
    { id: "settings", preload },
    { id: "export", preload: other }
  ]
}))

import { preloadModals, watchPreloadIntent } from "../../../router/services/route-preload.service"

beforeEach(() => {
  preload.mockClear()
  other.mockClear()
  document.body.innerHTML = ""
})

describe("preload on intent", () => {
  it("preloadModals only loads the named modals", () => {
    preloadModals(["settings", "nope"])
    expect(preload).toHaveBeenCalledTimes(1)
    expect(other).not.toHaveBeenCalled()
  })

  it("hovering or focusing an element with data-preload loads what it names, nothing else", () => {
    const stop = watchPreloadIntent()
    document.body.innerHTML = `<button data-preload="settings" id="a"><span id="in">x</span></button><button id="b">y</button>`
    document.getElementById("in")!.dispatchEvent(new Event("pointerover", { bubbles: true }))
    expect(preload).toHaveBeenCalledTimes(1)
    document.getElementById("b")!.dispatchEvent(new Event("pointerover", { bubbles: true }))
    expect(preload).toHaveBeenCalledTimes(1)
    stop()
    document.getElementById("a")!.dispatchEvent(new Event("pointerover", { bubbles: true }))
    expect(preload).toHaveBeenCalledTimes(1)
  })
})
