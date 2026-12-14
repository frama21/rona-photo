import type { RouteEntry } from "../paths"

/**
 * The paths registered more than once.
 * @param routes - The route registry.
 * @returns Each duplicated path once.
 */
export function duplicatePaths(routes: readonly RouteEntry[]): string[] {
  const seen = new Set<string>()
  const dupes = new Set<string>()
  for (const r of routes) (seen.has(r.path) ? dupes : seen).add(r.path)
  return [...dupes]
}

/**
 * Fails loudly when two modules claim the same path (the first would silently shadow the second).
 * @param routes - The route registry.
 * @returns The same registry.
 */
export function assertUniquePaths(routes: RouteEntry[]): RouteEntry[] {
  const dupes = duplicatePaths(routes)
  if (dupes.length) throw new Error(`Duplicate route path(s) in routes.ts: ${dupes.join(", ")}`)
  return routes
}
