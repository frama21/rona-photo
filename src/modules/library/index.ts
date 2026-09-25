/** Library (`/p/:projectId/library`): grid, catalog sidebar, metadata panel and Compare. Loads on demand. */
import { lazy } from "react"
import { PATTERNS, type RouteEntry } from "@/app/router/paths"

export const route: RouteEntry = {
  path: PATTERNS.library,
  page: lazy(() => import("./page").then(m => ({ default: m.LibraryPage })))
}
