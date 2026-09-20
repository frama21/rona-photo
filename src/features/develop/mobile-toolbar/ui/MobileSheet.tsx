/**
 * Mobile inline tool panel (<md; UID §8.3).
 *
 * Not an overlay: it's a normal flex child in the Develop column, so opening it
 * shrinks the viewer and pushes the filmstrip up instead of covering them —
 * there is no backdrop and nothing dims. The `animate-sheet-up` keyframe grows
 * its height from 0, so the push reads as a smooth reveal.
 */
import type { ReactNode } from "react"
import { X } from "lucide-react"
import { Button } from "@shared/ui"
import { useT } from "@shared/i18n"

export interface MobileSheetProps {
  open: boolean
  title?: string
  onClose: () => void
  children: ReactNode
}

export function MobileSheet({ open, title, onClose, children }: MobileSheetProps) {
  const t = useT()

  if (!open) return null
  return (
    <section
      aria-label={title ?? "Tool panel"}
      className="animate-sheet-up flex h-[40vh] shrink-0 flex-col overflow-hidden border-t border-panel-border bg-panel md:hidden"
    >
      <div className="flex shrink-0 items-center justify-between border-b border-panel-border px-4 py-1.5">
        <span className="text-sm font-medium">{title}</span>
        <Button
          variant="ghost"
          size="icon"
          className="h-9 w-9"
          aria-label={t("develop.mobile-sheet.close-panel")}
          onClick={onClose}
        >
          <X aria-hidden="true" />
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">{children}</div>
    </section>
  )
}
