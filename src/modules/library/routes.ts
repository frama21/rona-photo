/** Library (`/p/:projectId/library`): grid, catalog sidebar, metadata panel and Compare. Loads on demand. */
import { lazy } from "react"
import { PATTERNS, type RouteEntry } from "@/app/router/paths"

export const routes: RouteEntry[] = [
  {
    path: PATTERNS.library,
    view: "library",
    page: lazy(() => import("./page").then(m => ({ default: m.LibraryPage })))
  }
]
