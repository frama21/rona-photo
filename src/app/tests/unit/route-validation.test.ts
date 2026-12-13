/** Route and modal discovery: what the globs collect is well-formed. */
import { describe, it, expect } from "vitest"
import { ROUTES } from "@/app/router/constants/routes.constants"
import { MODALS } from "@/app/modals/constants/modal-host.constants"
import { assertUniquePaths, duplicatePaths } from "@/app/router/helpers/route-validation.helpers"
import { PATTERNS, paths } from "@/app/router/paths"

const LAZY = Symbol.for("react.lazy")

describe("discovered routes", () => {
  it("have no duplicate paths", () => {
    expect(duplicatePaths(ROUTES)).toEqual([])
    const [first] = ROUTES
    expect(() => assertUniquePaths([first, first])).toThrow(first.path)
  })

  it("carry the required fields, and every path is one paths.ts builds", () => {
    const known = new Set<string>(Object.values(PATTERNS))
    for (const r of ROUTES) {
      expect(r.path, r.view).toMatch(/^\//)
      expect(["welcome", "library", "develop"]).toContain(r.view)
      expect(r.page, r.path).toBeTruthy()
      expect(known.has(r.path), `${r.path} is not a PATTERNS entry`).toBe(true)
    }
    // Each pattern is the shape of the matching `paths.*` builder.
    expect(paths.welcome()).toBe(PATTERNS.welcome)
    expect(paths.library("p")).toBe(PATTERNS.library.replace(":projectId", "p"))
    expect(paths.develop("p", "i")).toBe(PATTERNS.develop.replace(":projectId", "p").replace(":imageId", "i"))
  })

  it("load every screen but Welcome lazily, with a preload", () => {
    for (const r of ROUTES.filter(x => x.view !== "welcome")) {
      expect((r.page as unknown as { $$typeof: symbol }).$$typeof, r.path).toBe(LAZY)
      expect(r.preload, r.path).toBeTypeOf("function")
    }
  })
})

describe("discovered modals", () => {
  it("have unique ids and lazy pages", () => {
    const ids = MODALS.map(m => m.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const m of MODALS) expect((m.page as unknown as { $$typeof: symbol }).$$typeof, m.id).toBe(LAZY)
  })
})
