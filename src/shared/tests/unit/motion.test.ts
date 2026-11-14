import { describe, it, expect, afterEach, vi } from "vitest"
import { prefersReducedMotion, scrollBehavior } from "@/shared/helpers/motion.helper"

afterEach(() => {
  vi.unstubAllGlobals()
  delete document.documentElement.dataset.reduceMotion
})

describe("prefersReducedMotion", () => {
  it("follows only the in-app switch", () => {
    expect(prefersReducedMotion()).toBe(false)
    document.documentElement.dataset.reduceMotion = "true"
    expect(prefersReducedMotion()).toBe(true)
    document.documentElement.dataset.reduceMotion = "false"
    expect(prefersReducedMotion()).toBe(false)
  })

  it("ignores the OS preference (owner decision, ADR-0038)", () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduce") }))
    expect(prefersReducedMotion()).toBe(false)
  })
})

describe("scrollBehavior", () => {
  it("is smooth normally and instant under the switch", () => {
    expect(scrollBehavior()).toBe("smooth")
    document.documentElement.dataset.reduceMotion = "true"
    expect(scrollBehavior()).toBe("auto")
  })
})
