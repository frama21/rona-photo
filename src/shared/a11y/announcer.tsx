/**
 * Screen-reader announcements (SDD §10, WCAG 4.1.3 status messages): two always-mounted live regions, polite and
 * assertive, fed by `announce()` from anywhere — components, store subscribers, engine callbacks. Mount
 * <AnnouncerRegions /> once at the app root. Setting the same message twice in a row still announces (a zero-width
 * suffix flips), and each message clears itself so the region does not accumulate stale text.
 */
import { useSyncExternalStore } from "react"

export type Politeness = "polite" | "assertive"

interface State {
  polite: string
  assertive: string
}

let state: State = { polite: "", assertive: "" }
const listeners = new Set<() => void>()
const timers: Partial<Record<Politeness, ReturnType<typeof setTimeout>>> = {}
const CLEAR_AFTER_MS = 5000

/**
 * Replaces the live-region state and notifies subscribers.
 * @param next - The new state.
 */
function set(next: State) {
  state = next
  listeners.forEach(l => l())
}

/** Repeated polite updates (a slider being dragged, arrow nudges) are spoken at most this often; the latest wins. */
const POLITE_GAP_MS = 250
let lastPolite = -Infinity
let pendingPolite: ReturnType<typeof setTimeout> | undefined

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
function emit(message: string, politeness: Politeness): void {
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
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function AnnouncerRegions() {
  const s = useSyncExternalStore(
    subscribe,
    () => state,
    () => state
  )
  return (
    <>
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {s.polite}
      </div>
      <div role="alert" aria-live="assertive" aria-atomic="true" className="sr-only">
        {s.assertive}
      </div>
    </>
  )
}
