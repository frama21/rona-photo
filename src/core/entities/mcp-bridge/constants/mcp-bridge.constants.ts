import type { McpApp, McpErrorCode } from "../types"

/** Default WebSocket port per app (127.0.0.1). The server reads `<APP>_MCP_PORT`; the tab uses the port in Settings. */
export const MCP_BRIDGE_PORTS: Record<McpApp, number> = {
  "rona-photo": 41173,
  "nata-sort": 41174,
  "kala-video": 41175
}

/** Tab origins the server accepts; `<APP>_MCP_ORIGINS` (comma separated) adds more, for tests. */
export const MCP_BRIDGE_ORIGINS: Record<McpApp, readonly string[]> = {
  "rona-photo": ["https://rona.frama.my.id", "http://localhost:5173", "http://127.0.0.1:5173"],
  "nata-sort": ["https://nata.frama.my.id", "http://localhost:5174", "http://127.0.0.1:5174"],
  "kala-video": ["https://kala.frama.my.id", "http://localhost:5175", "http://127.0.0.1:5175"]
}

/** Bridge protocol version; the server refuses a `hello` with another one. */
export const MCP_BRIDGE_PROTOCOL = 1

/** Largest message either side accepts (bytes): the server refuses a bigger frame, the tab ignores one. */
export const MCP_MAX_MESSAGE_BYTES = 8 * 1024 * 1024

/** Calls the tab holds waiting; more are answered `BUSY` (the server sends one at a time, so a flood is not the agent). */
export const MCP_MAX_QUEUED_CALLS = 20

/** Timeout of one `call` (ms); a `progress` message resets it. */
export const MCP_CALL_TIMEOUT_MS = 120_000

export const MCP_ERROR_CODES: readonly McpErrorCode[] = [
  "NO_TAB",
  "NO_PROJECT",
  "NOT_FOUND",
  "INVALID",
  "BUSY",
  "DENIED",
  "FAILED"
]

export const MCP_APPS: readonly McpApp[] = ["nata-sort", "rona-photo", "kala-video"]

/** WebSocket close code and reason when a second tab connects. */
export const MCP_ANOTHER_TAB_CODE = 4001
export const MCP_ANOTHER_TAB_REASON = "Another RONA tab is connected"

/** The audit log in a project's root folder, kept to the last `MCP_LOG_MAX_LINES` lines. */
export const MCP_LOG_FILENAME = ".rona-mcp-log.jsonl"
export const MCP_LOG_MAX_LINES = 1000

/** Most photos one call may name, and the page size of `list_photos`. */
export const MCP_MAX_PHOTOS = 5000
export const MCP_LIST_LIMIT_DEFAULT = 200
export const MCP_LIST_LIMIT_MAX = 1000

/** The names a label may take besides a canonical hex colour. */
export const MCP_LABELS: readonly string[] = ["red", "yellow", "green", "blue", "purple", "none"]
/** What a bad label says: the names, and the one accepted form of a custom colour. */
export const MCP_BAD_LABEL =
  "label must be red, yellow, green, blue, purple, none, or a hex colour like #14b8a6 (lowercase, 6 digits)"
export const MCP_FLAGS: readonly string[] = ["pick", "reject", "none"]
export const MCP_EXPORT_FORMATS: readonly string[] = ["jpeg", "png", "tiff"]
