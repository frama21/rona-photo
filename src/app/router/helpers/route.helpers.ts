import type { AppView } from "@/app/stores"
import type { RouteEntry } from "../paths"
import { ROUTES } from "../constants/routes.constants"

/**
 * The route that shows a screen.
 * @param view - The store's current view.
 * @returns Its route entry.
 */
export function routeForView(view: AppView): RouteEntry {
  const route = ROUTES.find(r => r.view === view)
  if (!route) throw new Error(`No module registers a route for the "${view}" view (routes.ts)`)
  return route
}
