import type * as React from "react"
import type { ModalId } from "@/app/stores"

export interface ModalFrameProps {
  /** The modal whose open flag drives the dialog. */
  id: ModalId
  /** Classes for the dialog content (its width). */
  className?: string
  /** Replaces the plain open/close (e.g. to clear staged state on close). */
  onOpenChange?: (open: boolean) => void
  children: React.ReactNode
}
