import type { AppEventListener, AppEventName, AppEvents } from "../types/app-events.types"

const listeners = new Map<AppEventName, Set<AppEventListener<AppEventName>>>()

/**
 * Subscribes to an event.
 * @param name - The event.
 * @param listener - Called with its payload.
 * @returns A function that unsubscribes.
 */
export function on<K extends AppEventName>(name: K, listener: AppEventListener<K>): () => void {
  const set = listeners.get(name) ?? new Set()
  set.add(listener as AppEventListener<AppEventName>)
  listeners.set(name, set)
  return () => set.delete(listener as AppEventListener<AppEventName>)
}

/**
 * Notifies every listener, synchronously and in subscription order.
 * @param name - The event.
 * @param payload - Its payload.
 */
export function emit<K extends AppEventName>(name: K, payload: AppEvents[K]): void {
  for (const l of [...(listeners.get(name) ?? [])]) l(payload) // NOSONAR: snapshot so a listener that (un)subscribes mid-emit does not change this pass
}

/**
 * Asks listeners in turn until one handles the event.
 * @param name - The event.
 * @param payload - Its payload.
 * @returns True when a listener handled it.
 */
export function request<K extends AppEventName>(name: K, payload: AppEvents[K]): boolean {
  for (const l of [...(listeners.get(name) ?? [])]) if (l(payload) === true) return true // NOSONAR: snapshot so a listener that (un)subscribes mid-request does not change this pass
  return false
}
