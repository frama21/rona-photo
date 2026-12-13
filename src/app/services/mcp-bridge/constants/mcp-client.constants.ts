import type { ModalId } from "@/app/stores"

/** First and longest wait between attempts to reach the MCP server while Claude Code is not running (ms). */
export const RECONNECT_MIN_MS = 1000
export const RECONNECT_MAX_MS = 5000
/** How long a connection must stay open before it counts as connected (a second tab is closed at once). */
export const CONNECTED_SETTLE_MS = 400

/** Dialogs that hold the user in a task. Settings, shortcuts and diagnostics only show things, so they do not count. */
export const BLOCKING_MODALS: readonly ModalId[] = ["import", "export", "enhance", "preset-sync"]
