import type * as React from "react"
import type { ModalId } from "@/app/stores"
import type { DialogLayout } from "@/shared/components/ui"

export interface ModalFrameProps {
  /** The modal whose open flag drives the dialog. */
  id: ModalId
  /** Classes for the dialog content (its width). */
  className?: string
  /** "auto" (default): bottom sheet on the phone layout, centred on desktop; "center": centred everywhere. */
  layout?: DialogLayout
  /** Replaces the plain open/close (e.g. to clear staged state on close). */
  onOpenChange?: (open: boolean) => void
  children: React.ReactNode
}
