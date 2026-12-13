import { announce } from "../../a11y"
import { SHOW_MS } from "../constants/action-hud.constants"
import type { ActionHudState } from "../types/action-hud.types"

let state: ActionHudState | null = null
let nextId = 0
let timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()

/** Notifies every subscriber that the shown message changed. */
function emitChange(): void {
  for (const l of listeners) l()
}

/**
 * Subscribes to the HUD (for useSyncExternalStore).
 * @param listener - Called on every change.
 * @returns The unsubscribe function.
 */
export function subscribeActionHud(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/**
 * The message being shown.
 * @returns The state, or null when nothing is shown.
 */
export function getActionHud(): ActionHudState | null {
  return state
}

/**
 * Confirms a quick action (a rating, a flag, an undo) in a small pill that replaces itself, and tells screen readers.
 * Unlike a toast it never stacks, takes no focus and has no buttons: it is for actions that already happened.
 * @param message - The text, already translated.
 */
export function showAction(message: string): void {
  state = { id: ++nextId, message }
  announce(message)
  emitChange()
  clearTimeout(timer)
  timer = setTimeout(() => {
    state = null
    emitChange()
  }, SHOW_MS)
}

/** Test helper: clears the pill and its timer. */
export function resetActionHud(): void {
  clearTimeout(timer)
  state = null
  emitChange()
}
