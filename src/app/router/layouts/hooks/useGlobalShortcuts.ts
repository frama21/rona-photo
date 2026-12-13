/**
 * Global keyboard shortcut handling (UID §11.1, PRD FR-SYS-003).
 * One window-level keydown listener dispatching to store actions.
 */

import { useEffect } from "react"
import { useAppStore } from "@/app/stores"
import {
  isInsideOverlay,
  isEditableTarget,
  runAction,
  findShortcutAction
} from "@/app/router/layouts/helpers/use-global-shortcuts.helpers"

/**
 * Installs the app-wide keydown listener. Mount once (e.g. in the app root).
 * Context-scoped shortcuts win over global ones on the same key — in Develop
 * the '0' key means "fit to screen", in Library it means "remove rating".
 */
export function useGlobalShortcuts(): void {
  useEffect(() => {
    /**
     * Matches a key press against the effective shortcuts and runs the first action that applies.
     * @param e - The keyboard event.
     */
    function onKeyDown(e: KeyboardEvent): void {
      if (e.defaultPrevented || e.repeat) return
      if (isEditableTarget(e.target) || isInsideOverlay(e.target)) return

      const state = useAppStore.getState()
      const action = findShortcutAction(e, state)
      if (!action) return
      if (runAction(action, state)) {
        e.preventDefault()
      }
    }

    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])
}
