import { lazy, Suspense } from "react"
import { useAppStore } from "@/shared/store"

// The help dialog (and the dialog primitives it needs) loads the first time it is opened, not with the first paint.
const Dialog = lazy(() => import("./ShortcutsHelpDialog").then(m => ({ default: m.ShortcutsHelpDialog })))

/** Public entry: mounts the real dialog only while it is open. */
export function ShortcutsHelpDialog(): React.JSX.Element | null {
  const open = useAppStore(s => s.ui.shortcutsHelpOpen)
  return open ? (
    <Suspense fallback={null}>
      <Dialog />
    </Suspense>
  ) : null
}
