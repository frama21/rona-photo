import type { State, Politeness } from "../types/announcer.types"
import { POLITE_GAP_MS, CLEAR_AFTER_MS } from "../constants/announcer.constant"

/** The live regions' text; `AnnouncerRegions` renders it. */
let state: State = { polite: "", assertive: "" }
const listeners = new Set<() => void>()
let lastPolite = -Infinity
let pendingPolite: ReturnType<typeof setTimeout> | undefined
const timers: Partial<Record<Politeness, ReturnType<typeof setTimeout>>> = {}

/**
 * The current live-region text (for useSyncExternalStore).
 * @returns The state.
 */
export function getAnnouncerState(): State {
  return state
}

/**
 * Replaces the live-region state and notifies subscribers.
 * @param next - The new state.
 */
export function set(next: State) {
  state = next
  listeners.forEach(l => l())
}

/**
 * Reads a message to screen-reader users through a live region. Polite messages are spaced out so they don't cut each other off.
 * @param message - The text to announce.
 * @param politeness - `assertive` interrupts; `polite` waits its turn.
 * @returns Nothing.
 */
export function announce(message: string, politeness: Politeness = "polite"): void {
  if (politeness === "assertive") return emit(message, politeness)
  const wait = lastPolite + POLITE_GAP_MS - Date.now()
  clearTimeout(pendingPolite)
  if (wait <= 0) return emit(message, politeness)
  pendingPolite = setTimeout(() => emit(message, politeness), wait)
}

/**
 * Writes the message into its live region (repeating text is made distinct so it is read again).
 * @param message - The text to announce.
 * @param politeness - Which live region to use.
 */
export function emit(message: string, politeness: Politeness): void {
  if (politeness === "polite") lastPolite = Date.now()
  const current = state[politeness]
  // A repeated identical message is not re-read unless the text node changes.
  const text = current === message ? message + "​" : message
  set({ ...state, [politeness]: text })
  clearTimeout(timers[politeness])
  timers[politeness] = setTimeout(() => set({ ...state, [politeness]: "" }), CLEAR_AFTER_MS)
}

/** Test helper: empties both regions and cancels pending clears. */
export function resetAnnouncer(): void {
  clearTimeout(pendingPolite)
  lastPolite = -Infinity
  clearTimeout(timers.polite)
  clearTimeout(timers.assertive)
  set({ polite: "", assertive: "" })
}

/**
 * Subscribes to live-region changes (for useSyncExternalStore).
 * @param listener - Called on every change.
 * @returns The unsubscribe function.
 */
export function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
