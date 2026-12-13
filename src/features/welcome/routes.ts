/** Welcome (`/welcome`): recent projects, new project, open a folder. Eager — it is the first paint. */
import { PATTERNS, type RouteEntry } from "@/app/router/paths"
import { WelcomePage } from "./pages/WelcomePage"

export const routes: RouteEntry[] = [{ path: PATTERNS.welcome, view: "welcome", page: WelcomePage }]
