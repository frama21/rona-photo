/**
 * Route registry (ADR-0021): every page module's `routes.ts`, collected at build time. Adding a page is its folder and
 * its routes.ts; app/router and App.tsx read this list, never a module by name. Modal modules have no routes.ts.
 */
import type { RouteEntry } from "../paths"
import { assertUniquePaths } from "../helpers/route-validation.helpers"

/** Every route of every page module. */
export const ROUTES: RouteEntry[] = assertUniquePaths(
  Object.values(import.meta.glob<{ routes: RouteEntry[] }>("/src/features/*/routes.ts", { eager: true })).flatMap(
    m => m.routes
  )
)
