import type { ConfirmOptions, DialogRequest, PromptOptions } from "../types/confirm-dialog.types"

/* Module-level queue (standalone, like the toasts): the first request is the one on screen. */
let queue: DialogRequest[] = []
const listeners = new Set<() => void>()

/** Notifies every subscriber that the queue changed. */
function emitChange(): void {
  for (const listener of listeners) listener()
}

/**
 * Subscribes to queue changes (for useSyncExternalStore).
 * @param listener - Called on every change.
 * @returns The unsubscribe function.
 */
export function subscribeDialogs(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/**
 * The request on screen, if any.
 * @returns The first queued request, or null.
 */
export function currentDialog(): DialogRequest | null {
  return queue[0] ?? null
}

/**
 * Closes the request on screen with its answer.
 * @param answer - true/false for a confirmation, the text (or null) for a prompt.
 */
export function settleDialog(answer: boolean | string | null): void {
  const [first, ...rest] = queue
  if (!first) return
  queue = rest
  emitChange()
  if (first.kind === "confirm") first.resolve(answer === true)
  else first.resolve(typeof answer === "string" ? answer : null)
}

/**
 * Asks a yes/no question in an in-app modal (replaces `window.confirm`).
 * @param opts - Title, description, button text and whether the action is destructive.
 * @returns True when confirmed.
 */
export function confirmDialog(opts: ConfirmOptions): Promise<boolean> {
  return new Promise(resolve => {
    queue = [...queue, { ...opts, kind: "confirm", resolve }]
    emitChange()
  })
}

/**
 * Asks for one line of text in an in-app modal (replaces `window.prompt`).
 * @param opts - Title, field label, starting value and button text.
 * @returns The trimmed text, or null when cancelled or left empty.
 */
export function promptDialog(opts: PromptOptions): Promise<string | null> {
  return new Promise(resolve => {
    queue = [...queue, { ...opts, kind: "prompt", resolve }]
    emitChange()
  })
}
