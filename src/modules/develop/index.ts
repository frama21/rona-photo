/** Develop (`/p/:projectId/develop/:imageId`): viewer, adjustment panels, masking, history, presets. Loads on demand. */
import { lazy } from "react"
import { PATTERNS, type RouteEntry } from "@/app/router/paths"

export const route: RouteEntry = {
  path: PATTERNS.develop,
  page: lazy(() => import("./page").then(m => ({ default: m.DevelopPage })))
}
