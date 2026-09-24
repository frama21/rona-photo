/**
 * Cancellation registry for long-running status-bar operations (AI enhancement,
 * export). The cancel callback (an AbortController.abort, or a flag setter) is a
 * function, so it lives here rather than in the serializable store — the store
 * only carries a `cancellable` flag per Operation. The status bar's ✕ button
 * calls `requestOperationCancel(id)`.
 */
const cancellers = new Map<string, () => void>()

/**
 * Registers how to cancel a running operation, so the status bar's cancel button can reach it.
 * @param id - The operation id.
 * @param cancel - Stops the operation.
 */
export function registerOperationCancel(id: string, cancel: () => void): void {
  cancellers.set(id, cancel)
}

/**
 * Forgets an operation's cancel callback (call when it finishes).
 * @param id - The operation id.
 */
export function unregisterOperationCancel(id: string): void {
  cancellers.delete(id)
}

/**
 * Invokes the cancel callback registered for `id` (no-op if none/already gone).
 * @param id - The operation id.
 */
export function requestOperationCancel(id: string): void {
  cancellers.get(id)?.()
}
