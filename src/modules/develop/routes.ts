/** Develop (`/p/:projectId/develop/:imageId`): viewer, adjustment panels, masking, history, presets. Loads on demand. */
import { lazy } from "react"
import { PATTERNS, type RouteEntry } from "@/app/router/paths"

export const routes: RouteEntry[] = [
  {
    path: PATTERNS.develop,
    view: "develop",
    page: lazy(() => import("./page").then(m => ({ default: m.DevelopPage }))),
    navbarActions: lazy(() =>
      import("./components/navbar-actions").then(m => ({ default: m.DevelopNavbarActions }))
    )
  }
]
