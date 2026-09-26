import type { ToastItem, ToastOptions } from "../types/toast.types"
import { recordError } from "@/shared/services/error-log.service"

/* Module-level store (standalone, not coupled to any app store). */
let toastItems: ToastItem[] = []
let nextToastId = 0
const listeners = new Set<() => void>()

/** Notifies every subscriber that the toast list changed. */
export function emitChange(): void {
  for (const listener of listeners) {
    listener()
  }
}

/**
 * Subscribes to toast changes (for useSyncExternalStore).
 * @param listener - Called on every change.
 * @returns The unsubscribe function.
 */
export function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/**
 * The current toasts.
 * @returns The toast list.
 */
export function getSnapshot(): ToastItem[] {
  return toastItems
}

/**
 * Show a toast. Returns its id for programmatic dismissal via dismissToast.
 * @param opts - Type, title, description, duration and optional action.
 * @returns The toast's id.
 */
export function toast(opts: ToastOptions): number {
  const id = ++nextToastId
  if (opts.type === "error") recordError(opts.description ? `${opts.title}: ${opts.description}` : opts.title)
  toastItems = [
    ...toastItems,
    {
      id,
      type: opts.type ?? "info",
      title: opts.title,
      description: opts.description,
      // Errors stay until dismissed: a phone user must be able to read (and report) them.
      duration: opts.type === "error" ? 0 : (opts.duration ?? 4000),
      action: opts.action
    }
  ]
  emitChange()
  return id
}

/**
 * Dismiss a toast by the id returned from toast().
 * @param id - The toast's id.
 */
export function dismissToast(id: number): void {
  if (!toastItems.some(item => item.id === id)) return
  toastItems = toastItems.filter(item => item.id !== id)
  emitChange()
}
