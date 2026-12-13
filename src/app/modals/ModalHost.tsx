/**
 * Renders modal modules (ADR-0020): each is opened with `ui.openModal(id)` and lives in `src/features/<id>`. Adding or
 * removing a modal is its folder plus nothing else (MODALS is discovered).
 */

import { Suspense, useEffect, useState } from "react"
import { useAppStore, type ModalEntry } from "@/app/stores"
import { isModalOpen } from "@/app/stores/ui.store"
import { GlobalErrorBoundary } from "../providers/ErrorBoundary"
import { ModalFallback } from "@/shared/components/ui"
import { MODALS } from "./constants/modal-host.constants"
import "./services/modal-registry.service"

/**
 * One modal: mounted while open; `keepMounted` ones stay mounted after the first open so they animate closed.
 * @param props - `modal`: the modal module's entry.
 */
function ModalSlot({ modal }: Readonly<{ modal: ModalEntry }>) {
  const open = useAppStore(s => isModalOpen(s.ui, modal.id))
  const [opened, setOpened] = useState(open)
  if (open && !opened) setOpened(true)
  if (!open && !(modal.keepMounted && opened)) return null
  const Page = modal.page
  return (
    // A modal that fails to load or render is toasted and skipped: it must not take the whole app down with it.
    <GlobalErrorBoundary fallback={null}>
      <Suspense fallback={<ModalFallback />}>
        <Page />
      </Suspense>
    </GlobalErrorBoundary>
  )
}

/** Every modal module; the project screens' modals preload once a project is open (they used to ship with them). */
export function ModalHost() {
  const projectOpen = useAppStore(s => s.catalog.projectId !== null)
  useEffect(() => {
    if (projectOpen) for (const m of MODALS) if (m.keepMounted) void m.preload?.()
  }, [projectOpen])
  return (
    <>
      {MODALS.map(m => (
        <ModalSlot key={m.id} modal={m} />
      ))}
    </>
  )
}
