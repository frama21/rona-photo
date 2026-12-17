import { describe, it, expect, afterEach } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { prefersReducedMotion, scrollBehavior } from "@/shared/helpers"

afterEach(() => {
  unstubAllGlobals()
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

  it("follows the OS preference too; the switch only adds to it", () => {
    stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduce") }))
    expect(prefersReducedMotion()).toBe(true)
  })
})

describe("scrollBehavior", () => {
  it("is smooth normally and instant under the switch", () => {
    expect(scrollBehavior()).toBe("smooth")
    document.documentElement.dataset.reduceMotion = "true"
    expect(scrollBehavior()).toBe("auto")
  })
})
