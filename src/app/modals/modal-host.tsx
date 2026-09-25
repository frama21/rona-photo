/**
 * Renders modal modules (ADR-0020): each is opened with `ui.openModal(id)` and lives in `src/modules/<id>`. Adding or
 * removing a modal is its folder plus one line in MODALS.
 */
import { Suspense, useEffect, useState } from "react"
import { useAppStore, type ModalEntry } from "@/app/stores"
import { isModalOpen } from "@/app/stores/ui.store"
import { modal as settings } from "@/modules/settings"
import { modal as importPhotos } from "@/modules/import"
import { modal as exportPhotos } from "@/modules/export"
import { modal as diagnostics } from "@/modules/diagnostics"
import { modal as shortcutsHelp } from "@/modules/shortcuts-help"
import { modal as enhance } from "@/modules/enhance"
import { modal as presetSync } from "@/modules/preset-sync"

const MODALS: ModalEntry[] = [
  settings,
  importPhotos,
  exportPhotos,
  diagnostics,
  shortcutsHelp,
  enhance,
  presetSync
]

/**
 * One modal: mounted while open; `keepMounted` ones stay mounted after the first open so they animate closed.
 * @param props - `modal`: the modal module's entry.
 */
function ModalSlot({ modal }: { modal: ModalEntry }) {
  const open = useAppStore(s => isModalOpen(s.ui, modal.id))
  const [opened, setOpened] = useState(open)
  if (open && !opened) setOpened(true)
  if (!open && !(modal.keepMounted && opened)) return null
  const Page = modal.page
  return (
    <Suspense fallback={null}>
      <Page />
    </Suspense>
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
