import { describe, it, expect, afterEach, vi } from "vitest"
import { scrollBehavior } from "@/shared/helpers/motion.helper"

afterEach(() => vi.unstubAllGlobals())

describe("scrollBehavior", () => {
  it("is smooth normally and instant under prefers-reduced-motion", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }))
    expect(scrollBehavior()).toBe("smooth")
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduce") }))
    expect(scrollBehavior()).toBe("auto")
  })
})
