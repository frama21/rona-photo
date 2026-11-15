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
 * Show a toast (the `Toaster`'s live regions announce it). Returns its id for programmatic dismissal via dismissToast.
 * An identical toast that is still showing is not repeated; its id is returned instead.
 * @param opts - Type, title, description, duration and optional action.
 * @returns The toast's id.
 */
export function toast(opts: ToastOptions): number {
  const type = opts.type ?? "info"
  // The same message while it is still on screen is one notification, not a stack of copies.
  const same = toastItems.find(
    item => item.type === type && item.title === opts.title && item.description === opts.description
  )
  if (same) return same.id
  const id = ++nextToastId
  if (opts.type === "error") recordError(opts.description ? `${opts.title}: ${opts.description}` : opts.title)
  toastItems = [
    ...toastItems,
    {
      id,
      type,
      title: opts.title,
      description: opts.description,
      // Errors stay until dismissed: a phone user must be able to read (and report) them.
      duration: opts.type === "error" ? 0 : (opts.duration ?? 4000),
      action: opts.action
    }
  ]
  // At most 3 on screen (design system: Toast): the oldest that can go does; errors stay until dismissed.
  while (toastItems.length > 3) {
    const oldest = toastItems.find(item => item.type !== "error")
    if (!oldest) break
    toastItems = toastItems.filter(item => item !== oldest)
  }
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
