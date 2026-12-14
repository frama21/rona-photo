// ---- Handle persistence (reconnect project folders across sessions) -----

export const HANDLE_KEY_PREFIX = "dir-handle:"

/** Entries read between two yields to the event loop while scanning (keeps a huge folder from freezing the UI). */
export const SCAN_YIELD_EVERY = 200
