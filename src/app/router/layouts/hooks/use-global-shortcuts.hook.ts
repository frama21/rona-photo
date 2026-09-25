/**
 * Global keyboard shortcut handling (UID §11.1, PRD FR-SYS-003).
 * One window-level keydown listener dispatching to store actions.
 */

import { useEffect } from "react"
import { useAppStore } from "@/app/stores"
import {
  SHORTCUTS,
  matchShortcut,
  effectiveShortcut,
  type ShortcutAction,
  isCharacterShortcut,
  type ShortcutDef
} from "@/app/config/shortcuts.config"
import {
  isInsideOverlay,
  isEditableTarget,
  runAction
} from "@/app/router/layouts/helpers/use-global-shortcuts.helper"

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
      const view = state.ui.view
      const context: ShortcutDef["context"] | undefined =
        view === "develop" ? "develop" : view === "library" ? "library" : undefined

      const overrides = state.ui.shortcutOverrides
      let globalMatch: ShortcutAction | null = null
      let contextMatch: ShortcutAction | null = null
      for (const [name, baseDef] of Object.entries(SHORTCUTS) as Array<[ShortcutAction, ShortcutDef]>) {
        const def = effectiveShortcut(baseDef, overrides[name])
        if (!matchShortcut(e, def)) continue
        if (!state.ui.singleKeyShortcuts && isCharacterShortcut(def)) continue
        if (def.context) {
          if (def.context === context && contextMatch === null) contextMatch = name
        } else if (globalMatch === null) {
          globalMatch = name
        }
      }

      const action = contextMatch ?? globalMatch
      if (!action) return
      if (runAction(action, state)) {
        e.preventDefault()
      }
    }

    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])
}
