/** Welcome (`/welcome`): recent projects, new project, open a folder. Eager — it is the first paint. */
import { PATTERNS, type RouteEntry } from "@/app/router/paths"
import { WelcomePage } from "./page"

export const route: RouteEntry = { path: PATTERNS.welcome, page: WelcomePage }
