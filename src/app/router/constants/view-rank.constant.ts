import type { AppView } from "@/app/stores"

/** How deep a screen is, so a change to a higher rank slides forward and to a lower one slides back. */
export const VIEW_RANK: Record<AppView, number> = { welcome: 0, library: 1, develop: 2 }

/** The longest a screen change waits for its lazy chunk before it goes ahead anyway (ms). */
export const PRELOAD_WAIT_MS = 300
