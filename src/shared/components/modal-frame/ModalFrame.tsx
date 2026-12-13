import { isModalOpen, useAppStore } from "@/app/stores"
import { Dialog, DialogContent } from "@/shared/components/ui"
import type { ModalFrameProps } from "./types/modal-frame.types"

/** A modal module's dialog shell: open while its flag is set; the page composes the header and body inside. */
export function ModalFrame({ id, className, layout, onOpenChange, children }: Readonly<ModalFrameProps>) {
  const open = useAppStore(s => isModalOpen(s.ui, id))
  return (
    <Dialog
      open={open}
      onOpenChange={
        onOpenChange ??
        (next => (next ? useAppStore.getState().ui.openModal(id) : useAppStore.getState().ui.closeModal(id)))
      }
    >
      <DialogContent className={className} layout={layout}>
        {children}
      </DialogContent>
    </Dialog>
  )
}
