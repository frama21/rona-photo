/**
 * A small ring buffer of recent error messages, for "Copy diagnostics" (SRS-FTR-040) — the only thing that reads it.
 * Fed from one choke point, `toast({ type: "error" })`, so every error surfaced to the user is captured without
 * threading a logger through every call site.
 */
export const MAX_ENTRIES = 5
