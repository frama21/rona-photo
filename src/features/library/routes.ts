/** Library (`/p/:projectId/library`): grid, catalog sidebar, metadata panel and Compare. Loads on demand. */
import { lazy } from "react"
import { PATTERNS, type RouteEntry } from "@/app/router/paths"

/**
 * Loads the page chunk.
 * @returns The page component.
 */
const load = () => import("./pages/LibraryPage").then(m => ({ default: m.LibraryPage }))

export const routes: RouteEntry[] = [{ path: PATTERNS.library, view: "library", page: lazy(load), preload: load }]
