import { useShortcutsHelpStore } from "../stores/shortcuts-help.store"

/** Why the last binding was refused (another shortcut already uses it). */
export function ConflictMessage() {
  const conflict = useShortcutsHelpStore(s => s.conflict)
  if (!conflict) return null
  return (
    <p role="alert" className="text-xs text-danger">
      {conflict}
    </p>
  )
}
