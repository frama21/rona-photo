/** Develop (`/p/:projectId/develop/:imageId`): viewer, adjustment panels, masking, history, presets. Loads on demand. */
import { lazy } from "react"
import { PATTERNS, type RouteEntry } from "@/app/router/paths"

/**
 * Loads the page chunk.
 * @returns The page component.
 */
const loadPage = () => import("./pages/DevelopPage").then(m => ({ default: m.DevelopPage }))
/**
 * Loads the navbar actions chunk.
 * @returns The navbar actions component.
 */
const loadActions = () => import("./components/navbar-actions").then(m => ({ default: m.DevelopNavbarActions }))

export const routes: RouteEntry[] = [
  {
    path: PATTERNS.develop,
    view: "develop",
    page: lazy(loadPage),
    navbarActions: lazy(loadActions),
    preload: () => Promise.all([loadPage(), loadActions()])
  }
]
