/**
 * Typed route table (SRS-ARC-011, ADR-0004): the four screens, their hash paths, and the pure mapping between the
 * store's view state and a route. No router library and no DOM here, so all of it is unit-testable.
 * Hash paths (`#/develop`) keep the static PWA host free of server rewrites.
 */

export const ROUTES = {
  welcome: "#/",
  library: "#/library",
  develop: "#/develop",
  compare: "#/compare"
} as const

export type Route = keyof typeof ROUTES

/** The slice of store state that decides which screen is showing. */
export interface RouteState {
  projectId: string | null
  uiView: "welcome" | "library" | "develop"
  catalogView: "grid" | "loupe" | "compare" | "survey"
}

/**
 * The route for a store state: Welcome without a project, then Develop, Compare or Library.
 * @returns The matching route.
 */
export function routeOf({ projectId, uiView, catalogView }: RouteState): Route {
  if (!projectId || uiView === "welcome") return "welcome"
  if (uiView === "develop") return "develop"
  return catalogView === "compare" ? "compare" : "library"
}

/**
 * The URL hash for a route.
 * @param route - The route.
 * @returns Its hash, e.g. `#/develop`.
 */
export function pathOf(route: Route): string {
  return ROUTES[route]
}

/**
 * Unknown or hand-edited hashes resolve to `null`; the caller decides the fallback.
 * @param hash - The location hash, including `#`.
 * @returns The route, or null for an unknown hash.
 */
export function routeFromHash(hash: string): Route | null {
  const found = (Object.keys(ROUTES) as Route[]).find(r => ROUTES[r] === hash)
  return found ?? (hash === "" ? "welcome" : null)
}
