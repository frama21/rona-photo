import { lazy, Suspense } from "react"
import { useAppStore } from "@/shared/store"

// Loads the first time it is opened, not with the first paint.
const Dialog = lazy(() => import("./DiagnosticsDialog").then(m => ({ default: m.DiagnosticsDialog })))

/** Public entry: mounts the real dialog only while it is open. */
export function DiagnosticsDialog(): React.JSX.Element | null {
  const open = useAppStore(s => s.ui.diagnosticsOpen)
  return open ? (
    <Suspense fallback={null}>
      <Dialog />
    </Suspense>
  ) : null
}
