import { useEffect } from "react"
import { useAppStore } from "@/app/stores"
import { findShortcutConflict } from "@/app/config/shortcuts.config"
import { announce } from "@/shared/components/a11y"
import { useT } from "@/shared/i18n"
import { useShortcutsHelpStore } from "../stores/shortcuts-help.store"

/**
 * While rebinding, captures the next key combo. Capture phase + stopPropagation so the global dispatcher never fires
 * the key being bound.
 */
export function useShortcutCapture(): void {
  const t = useT()
  const capturing = useShortcutsHelpStore(s => s.capturing)
  const setShortcutOverride = useAppStore(s => s.ui.setShortcutOverride)

  // Fresh state each time the dialog mounts, as when it lived in component state (a close via Back included).
  useEffect(
    () => () => {
      useShortcutsHelpStore.getState().setCapturing(null)
      useShortcutsHelpStore.getState().setConflict(null)
    },
    []
  )

  useEffect(() => {
    if (!capturing) return
    const { setCapturing, setConflict } = useShortcutsHelpStore.getState()
    /**
     * Records the next key combination as the new binding (Escape cancels).
     * @param e - The keyboard event.
     */
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopPropagation()
      if (e.key === "Escape") {
        setCapturing(null)
        return
      }
      if (["Shift", "Control", "Meta", "Alt"].includes(e.key)) return // wait for a real key
      // A digit is recorded by its physical key (Shift+1 types "!" on some layouts); the numpad counts as the same key.
      const digit = /^(?:Digit|Numpad)(\d)$/.exec(e.code)
      const key = digit ? digit[1] : e.key.length === 1 ? e.key.toLowerCase() : e.key
      const binding = {
        key,
        code: digit ? `Digit${digit[1]}` : undefined,
        ctrlOrCmd: e.metaKey || e.ctrlKey || undefined,
        shift: e.shiftKey || undefined,
        alt: e.altKey || undefined
      }
      // A binding another shortcut already uses is refused, and says so (SRS-CTL-017).
      const other = findShortcutConflict(capturing, binding, useAppStore.getState().ui.shortcutOverrides)
      if (other) {
        const message = t("shortcuts.shortcuts-help-dialog.conflict", {
          action: t(`shortcuts.action.${capturing}`),
          other: t(`shortcuts.action.${other}`)
        })
        setConflict(message)
        announce(message, "assertive")
      } else {
        setConflict(null)
        setShortcutOverride(capturing, binding)
      }
      setCapturing(null)
    }
    window.addEventListener("keydown", onKey, true)
    return () => window.removeEventListener("keydown", onKey, true)
  }, [capturing, setShortcutOverride, t])
}
