import { lazy, Suspense, useState, useSyncExternalStore } from "react"
import { currentDialog, subscribeDialogs } from "./services/confirm-dialog.service"

const Host = lazy(() => import("./confirm-dialog").then(m => ({ default: m.ConfirmDialogHost })))

/**
 * Mounts the confirmation host the first time a question is asked, so the dialog code is not part of the first load
 * (the Welcome screen asks nothing). The request queue lives in the service, so the question waits for the host.
 * @returns The lazily loaded host, or nothing until the first request.
 */
export function ConfirmDialogGate() {
  const asked = useSyncExternalStore(
    subscribeDialogs,
    () => currentDialog() !== null,
    () => false
  )
  const [wanted, setWanted] = useState(false)
  if (asked && !wanted) setWanted(true)
  return wanted ? (
    <Suspense fallback={null}>
      <Host />
    </Suspense>
  ) : null
}
