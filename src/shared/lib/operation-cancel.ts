/**
 * Cancellation registry for long-running status-bar operations (AI enhancement,
 * export). The cancel callback (an AbortController.abort, or a flag setter) is a
 * function, so it lives here rather than in the serializable store — the store
 * only carries a `cancellable` flag per Operation. The status bar's ✕ button
 * calls `requestOperationCancel(id)`.
 */
const cancellers = new Map<string, () => void>()

export function registerOperationCancel(id: string, cancel: () => void): void {
  cancellers.set(id, cancel)
}

export function unregisterOperationCancel(id: string): void {
  cancellers.delete(id)
}

/** Invokes the cancel callback registered for `id` (no-op if none/already gone). */
export function requestOperationCancel(id: string): void {
  cancellers.get(id)?.()
}
