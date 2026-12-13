import { announce } from "@/shared/components/a11y"
import { APP_NAME, FOCUS_FOLLOW_MS } from "../constants/screen-change.constants"

/** The last screen shown (null at page load, which the browser already announces). Same name again = a re-mount. */
let lastName: string | null = null

/**
 * Moves focus to a main landmark, unless something already holds it (the control that was clicked is gone with the old
 * screen, so focus is on the body; a dialog opened at the same time keeps its own focus).
 * @param doc - The document.
 * @param main - The landmark.
 * @returns Whether focus was moved.
 */
function focusMain(doc: Document, main: HTMLElement): boolean {
  if (doc.activeElement !== doc.body && doc.activeElement !== null) return false
  main.tabIndex = -1
  main.focus({ preventScroll: true })
  return true
}

/**
 * After a screen (Welcome, Library, Develop) is on the page: puts its name in the tab title and, when the user moved
 * here from another screen, announces it and moves keyboard focus to its main landmark (named by the page itself).
 * A screen may swap its landmark while it opens (Develop shows "no image" until the photo is ready), so for a moment
 * focus follows a replacement instead of being dropped with the old element.
 * @param doc - The document (injectable for tests).
 */
export function applyScreenChange(doc: Document = document): void {
  const main = doc.getElementById("main-content")
  const name = main?.getAttribute("aria-label")
  if (!main || !name) return
  doc.title = `${name} — ${APP_NAME}`
  const moved = lastName !== null && lastName !== name
  lastName = name
  if (!moved) return
  announce(name)
  if (!focusMain(doc, main)) return

  const observer = new MutationObserver(() => {
    const next = doc.getElementById("main-content")
    if (!next || next === main || main.isConnected) return
    observer.disconnect()
    focusMain(doc, next)
  })
  observer.observe(doc.body, { childList: true, subtree: true })
  // Not tied to the component's effect cleanup: React StrictMode (dev) runs and cleans up the effect once before keeping it.
  setTimeout(() => observer.disconnect(), FOCUS_FOLLOW_MS)
}

/** Test helper: forgets that a screen was shown. */
export function resetScreenChange(): void {
  lastName = null
}
