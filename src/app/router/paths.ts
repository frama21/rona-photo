/**
 * Typed paths (ADR-0020): the only way to build or read an app URL. Modules import `paths`; nothing else hardcodes a
 * route. Pure — no React, no DOM — so it is unit-tested directly.
 */

/** One entry of a page module's `routes.ts`: the URL pattern, the screen (store view) it shows and its page. */
export interface RouteEntry {
  path: string
  view: "welcome" | "library" | "develop"
  page: import("react").ComponentType | import("react").LazyExoticComponent<import("react").ComponentType>
  /** Loads the page chunk ahead of the first visit (Library and Develop are lazy; Welcome is eager). */
  preload?: () => Promise<unknown>
  /** Screen-specific buttons the top navbar shows on the right (before help and settings). */
  navbarActions?: import("react").LazyExoticComponent<import("react").ComponentType>
}

/** A parsed app URL. */
export type AppLocation =
  | { kind: "welcome" }
  | { kind: "library"; projectId: string; compare: boolean }
  | { kind: "develop"; projectId: string; imageId: string }

const enc = encodeURIComponent

export const paths = {
  welcome: (): string => "/welcome",
  library: (projectId: string, opts: { compare?: boolean } = {}): string =>
    `/p/${enc(projectId)}/library${opts.compare ? "?view=compare" : ""}`,
  develop: (projectId: string, imageId: string): string => `/p/${enc(projectId)}/develop/${enc(imageId)}`
}

/** wouter patterns for the route switch. */
export const PATTERNS = {
  welcome: "/welcome",
  library: "/p/:projectId/library",
  develop: "/p/:projectId/develop/:imageId",
  project: "/p/:projectId/*"
} as const

/**
 * Parses a pathname + search into an app location; anything unknown is null (the caller decides the fallback).
 * @param pathname - `location.pathname`.
 * @param search - `location.search`, including `?` (or "").
 * @returns The location, or null.
 */
export function parseLocation(pathname: string, search = ""): AppLocation | null {
  if (pathname === "/welcome") return { kind: "welcome" }
  const m = /^\/p\/([^/]+)\/(library|develop\/([^/]+))\/?$/.exec(pathname)
  if (!m) return null
  let projectId: string
  let imageId: string | undefined
  try {
    projectId = decodeURIComponent(m[1])
    imageId = m[3] === undefined ? undefined : decodeURIComponent(m[3])
  } catch {
    return null // malformed escape in a hand-edited URL
  }
  if (imageId !== undefined) return { kind: "develop", projectId, imageId }
  return { kind: "library", projectId, compare: new URLSearchParams(search).get("view") === "compare" }
}

/**
 * The URL for a location.
 * @param loc - The location.
 * @returns Its path (with search for Compare).
 */
export function pathOf(loc: AppLocation): string {
  if (loc.kind === "welcome") return paths.welcome()
  if (loc.kind === "library") return paths.library(loc.projectId, { compare: loc.compare })
  return paths.develop(loc.projectId, loc.imageId)
}
