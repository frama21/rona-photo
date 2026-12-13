import { ConflictMessage } from "./components/ConflictMessage"
import { ResetShortcuts } from "./components/ResetShortcuts"
import { ShortcutList } from "./components/ShortcutList"
import { SingleKeyToggle } from "./components/SingleKeyToggle"

/** The grouped shortcut guide with rebinding: the single-key switch, every shortcut by group, conflicts and reset. */
export function ShortcutsPanel({ listClassName }: Readonly<{ listClassName?: string }>) {
  return (
    <div className="space-y-3">
      <SingleKeyToggle />
      <ShortcutList className={listClassName} />
      <ConflictMessage />
      <ResetShortcuts />
    </div>
  )
}
