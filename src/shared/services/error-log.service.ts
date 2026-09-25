/**
 * A small ring buffer of recent error messages, for "Copy diagnostics" (SRS-FTR-040) — the only thing that reads it.
 * Fed from one choke point, `toast({ type: "error" })`, so every error surfaced to the user is captured without
 * threading a logger through every call site.
 */
const MAX_ENTRIES = 5
let entries: string[] = []

/**
 * Adds an error to the in-memory ring buffer read by Copy diagnostics.
 * @param message - The error text; empty messages are ignored.
 */
export function recordError(message: string): void {
  if (!message) return
  entries = [message, ...entries].slice(0, MAX_ENTRIES)
}

/**
 * The most recent errors, newest first.
 * @returns The recorded messages.
 */
export function recentErrors(): readonly string[] {
  return entries
}

/** Test-only reset so one test's errors don't leak into the next. */
export function clearErrorLog(): void {
  entries = []
}
