/** Route registry (ADR-0021): every page module's routes.ts is collected, and each screen resolves to its route. */
import { describe, it, expect } from "bun:test"
import { ROUTES } from "@/app/router/constants/routes.constants"
import { routeForView } from "@/app/router/helpers/route.helpers"
import { PATTERNS } from "@/app/router/paths"

describe("route registry", () => {
  it("collects the welcome, library and develop routes from their modules", () => {
    expect(ROUTES.map(r => r.view).sort()).toEqual(["develop", "library", "welcome"])
    expect(routeForView("welcome").path).toBe(PATTERNS.welcome)
    expect(routeForView("library").path).toBe(PATTERNS.library)
    expect(routeForView("develop").path).toBe(PATTERNS.develop)
  })

  it("fails loudly for a screen no module registers", () => {
    expect(() => routeForView("nope" as never)).toThrow(/routes\.ts/)
  })
})
