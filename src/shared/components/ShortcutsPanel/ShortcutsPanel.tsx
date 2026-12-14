import { ConflictMessage, ResetShortcuts, ShortcutList, SingleKeyToggle } from "./components"

/** The grouped shortcut guide with rebinding: the single-key switch, every shortcut by group, conflicts and reset. */
export function ShortcutsPanel({ listClassName }: Readonly<{ listClassName?: string }>) {
  return (
    <div className="space-y-4">
      <SingleKeyToggle />
      <ShortcutList className={listClassName} />
      <ConflictMessage />
      <ResetShortcuts />
    </div>
  )
}
