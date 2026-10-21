import { describe, it, expect, vi, afterEach } from "vitest"
import { canViewTransition, nameSharedElement, runViewTransition } from "@/shared/helpers/view-transition.helper"

type Doc = { startViewTransition?: unknown }
const doc = document as unknown as Doc

afterEach(() => {
  delete doc.startViewTransition
  delete document.documentElement.dataset.reduceMotion
  document.body.innerHTML = ""
  vi.unstubAllGlobals()
})

/** A browser with View Transitions: runs the update, and ends the transition when `end` is called. */
function stubTransitions() {
  let end!: () => void
  const finished = new Promise<void>(r => (end = r))
  doc.startViewTransition = vi.fn((update: () => void) => {
    void update()
    return { finished }
  })
  return end
}

describe("canViewTransition", () => {
  it("needs the browser API and no reduced-motion preference (OS or the in-app switch)", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }))
    expect(canViewTransition()).toBe(false)
    stubTransitions()
    expect(canViewTransition()).toBe(true)
    document.documentElement.dataset.reduceMotion = "true"
    expect(canViewTransition()).toBe(false)
  })
})

describe("runViewTransition", () => {
  it("runs the update inside the transition, marks <html> while it runs and clears the marks (and shared names) after", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }))
    const end = stubTransitions()
    const update = vi.fn()
    document.body.innerHTML = `<img id="t">`
    nameSharedElement(document.getElementById("t")!, "photo")
    expect(document.getElementById("t")!.style.viewTransitionName).toBe("photo")

    runViewTransition(update, "forward")
    expect(update).toHaveBeenCalledTimes(1)
    expect(document.documentElement.dataset.vtDir).toBe("forward")
    expect("vt" in document.documentElement.dataset).toBe(true)

    end()
    await Promise.resolve()
    await Promise.resolve()
    expect("vt" in document.documentElement.dataset).toBe(false)
    expect(document.documentElement.dataset.vtDir).toBeUndefined()
    expect(document.getElementById("t")!.style.viewTransitionName).toBe("")
  })

  it("does not name a shared element where transitions are unavailable", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }))
    document.body.innerHTML = `<img id="t">`
    nameSharedElement(document.getElementById("t")!, "photo")
    expect(document.getElementById("t")!.style.viewTransitionName).toBe("")
  })
})
