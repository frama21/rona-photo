import { describe, it, expect, afterEach } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { prefersReducedMotion, readMotionTokens, scrollBehavior } from "@/shared/helpers"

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

describe("readMotionTokens", () => {
  it("falls back to the CSS defaults when the custom properties are unset or unparsable", () => {
    stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "" }))
    expect(readMotionTokens()).toEqual({ fast: 120, base: 180, easing: "cubic-bezier(0.23, 1, 0.32, 1)" })
  })

  it("reads the durations as numbers and trims the easing curve", () => {
    const tokens: Record<string, string> = {
      "--dur-fast": "90ms",
      "--dur-base": "250ms",
      "--ease-out": "  ease-in  "
    }
    stubGlobal("getComputedStyle", () => ({ getPropertyValue: (name: string) => tokens[name] ?? "" }))
    expect(readMotionTokens()).toEqual({ fast: 90, base: 250, easing: "ease-in" })
  })
})
