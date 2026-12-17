import { describe, it, expect, vi, afterEach } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { canViewTransition, nameSharedElement, runViewTransition } from "@/shared/services"

type Doc = { startViewTransition?: unknown }
const doc = document as unknown as Doc

afterEach(() => {
  delete doc.startViewTransition
  delete document.documentElement.dataset.reduceMotion
  delete document.documentElement.dataset.vt
  unstubAllGlobals()
})

/**
 * A browser with View Transitions: runs the update at once; each transition ends when its `end` is called.
 * @returns The `end` functions, in the order the transitions started.
 */
function stubTransitions() {
  const ends: Array<() => void> = []
  doc.startViewTransition = vi.fn((update: () => void) => {
    update()
    let end!: () => void
    const finished = new Promise<void>(r => (end = r))
    ends.push(end)
    return { finished }
  })
  return ends
}

describe("canViewTransition", () => {
  it("needs the browser API and the in-app Reduce animations switch off", () => {
    stubGlobal("matchMedia", () => ({ matches: false }))
    expect(canViewTransition()).toBe(false)
    stubTransitions()
    expect(canViewTransition()).toBe(true)
    document.documentElement.dataset.reduceMotion = "true"
    expect(canViewTransition()).toBe(false)
  })
})

describe("runViewTransition", () => {
  it("runs the update inside the transition and marks <html> only while it runs", async () => {
    const ends = stubTransitions()
    const update = vi.fn()
    runViewTransition(update, "forward")
    expect(update).toHaveBeenCalledTimes(1)
    expect("vt" in document.documentElement.dataset).toBe(true)
    ends[0]()
    await Promise.resolve()
    await Promise.resolve()
    expect("vt" in document.documentElement.dataset).toBe(false)
  })

  it("sets the direction, and clears it with the shared-element names when the transition ends", async () => {
    stubGlobal("matchMedia", () => ({ matches: false }))
    const ends = stubTransitions()
    document.body.innerHTML = `<img id="t">`
    const img = document.getElementById("t")!
    nameSharedElement(img, "photo")
    expect(img.style.viewTransitionName).toBe("photo")
    runViewTransition(() => undefined, "forward")
    expect(document.documentElement.dataset.vtDir).toBe("forward")
    ends[0]()
    await Promise.resolve()
    await Promise.resolve()
    expect(document.documentElement.dataset.vtDir).toBeUndefined()
    expect(img.style.viewTransitionName).toBe("")
    document.body.innerHTML = ""
  })

  it("an older transition ending does not clear the marker of a newer one", async () => {
    const ends = stubTransitions()
    runViewTransition(() => undefined, "back")
    runViewTransition(() => undefined, "back")
    ends[0]()
    await Promise.resolve()
    await Promise.resolve()
    expect("vt" in document.documentElement.dataset).toBe(true)
    ends[1]()
    await Promise.resolve()
    await Promise.resolve()
    expect("vt" in document.documentElement.dataset).toBe(false)
  })
})
