import { describe, it, expect, afterEach, vi } from "vitest"
import { prefersReducedMotion, scrollBehavior } from "@/shared/helpers/motion.helper"

afterEach(() => {
  vi.unstubAllGlobals()
  delete document.documentElement.dataset.reduceMotion
})

describe("prefersReducedMotion", () => {
  it("is on for the OS preference, for the in-app switch, and off when neither is set", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }))
    expect(prefersReducedMotion()).toBe(false)
    document.documentElement.dataset.reduceMotion = "true"
    expect(prefersReducedMotion()).toBe(true)
    delete document.documentElement.dataset.reduceMotion
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduce") }))
    expect(prefersReducedMotion()).toBe(true)
  })

  it("the switch cannot turn the OS preference off", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }))
    document.documentElement.dataset.reduceMotion = "false"
    expect(prefersReducedMotion()).toBe(true)
  })
})

describe("scrollBehavior", () => {
  it("is smooth normally and instant under prefers-reduced-motion or the switch", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }))
    expect(scrollBehavior()).toBe("smooth")
    document.documentElement.dataset.reduceMotion = "true"
    expect(scrollBehavior()).toBe("auto")
    delete document.documentElement.dataset.reduceMotion
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduce") }))
    expect(scrollBehavior()).toBe("auto")
  })
})
