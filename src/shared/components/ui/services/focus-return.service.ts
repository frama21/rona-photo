/** The last element focused outside any dialog: where focus goes back to when a store-driven dialog (no trigger) closes. */
let lastFocusedOutside: HTMLElement | null = null
if (typeof document !== "undefined") {
  document.addEventListener(
    "focusin",
    e => {
      const t = e.target
      if (t instanceof HTMLElement && !t.closest('[role="dialog"], [data-base-ui-focus-guard]'))
        lastFocusedOutside = t
    },
    true
  )
}

/**
 * The last element focused outside any dialog.
 * @returns The element, or null.
 */
export function lastFocusOutsideDialogs(): HTMLElement | null {
  return lastFocusedOutside
}
