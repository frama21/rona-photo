import { useAppStore } from "@/app/stores"
import { SHORTCUTS, effectiveShortcut, type ShortcutAction } from "@/app/config/shortcuts.config"
import { formatShortcut } from "../helpers/format-shortcut.helpers"

/**
 * The text of an action's current shortcut (the user's remap, if any), for a tooltip's `kbd`.
 * @param action - The shortcut action.
 * @returns The shortcut as text.
 */
export function useShortcutKey(action: ShortcutAction): string {
  const override = useAppStore(s => s.ui.shortcutOverrides[action])
  return formatShortcut(effectiveShortcut(SHORTCUTS[action], override))
}
