/**
 * Mobile inline tool panel (<md; UID §8.3).
 *
 * A docked, non-modal sheet: the first child of the glass bottom stack over the photo, so there is no backdrop and
 * nothing dims. The `animate-sheet-up` keyframe slides it up with the sheet curve (transform and opacity, never height).
 *
 * It has no header or close button: the bottom tabs and Edit tools that open it
 * also close it when tapped again, and chips replace any drill-down.
 *
 * It floats over the full-screen photo inside DevelopPage's glass bottom stack, so it
 * has no background of its own and stays short (22dvh, 9-14 rem) and compact.
 */

import { useEffect, useRef } from "react"
import { ChevronLeft, Info } from "lucide-react"
import { Button, IconTooltip } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { useDevelopUiStore } from "../../../stores/develop-ui.store"
import { UndoRedoButtons } from "../../navbar-actions/components/UndoRedoButtons"
import type { MobileSheetProps } from "@/features/develop/components/MobileToolbar/types/mobile-sheet.types"

export function MobileSheet({
  open,
  label,
  children,
  scrollKey,
  hidden = false,
  onClose,
  onBack
}: Readonly<MobileSheetProps>) {
  const t = useT()
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 })
  }, [scrollKey])

  // Escape closes the docked sheet; shortcuts keep working because it is non-modal.
  useEffect(() => {
    if (!open || hidden) return
    /**
     * Closes on Escape.
     * @param e - The key event.
     */
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) onClose()
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [open, hidden, onClose])

  if (!open) return null
  return (
    <section
      hidden={hidden}
      aria-label={label}
      // A docked, non-modal sheet (design guide): no scrim, taps outside never close it, shortcuts keep working.
      data-modal="false"
      className="mobile-dense animate-sheet-up flex max-h-[40dvh] shrink-0 flex-col [@media(max-height:759px)]:max-h-[35dvh] overflow-hidden rounded-t-xl border-t border-panel-border/40 md:hidden"
    >
      {/* The sheet's head: the handle in the middle; Undo, Redo and the photo's info (phone top bar has none) at the right. */}
      <div className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center">
        {onBack ? (
          <Button
            variant="text"
            size="small"
            className="min-h-11 justify-self-start"
            prependIcon={<ChevronLeft aria-hidden="true" />}
            onClick={onBack}
          >
            {t("develop.mobile-sheet.all-tools")}
          </Button>
        ) : (
          <span aria-hidden="true" />
        )}
        <button
          type="button"
          aria-label={t("develop.mobile-sheet.close")}
          onClick={onClose}
          className="flex h-11 w-16 items-center justify-center"
        >
          <span aria-hidden="true" className="h-1 w-9 rounded-full bg-muted-foreground/50" />
        </button>
        <span className="flex items-center justify-end gap-0.5 pr-1">
          <UndoRedoButtons />
          <IconTooltip label={t("common.info")}>
            <Button
              variant="text"
              size="small"
              label={t("common.info")}
              className="pointer-coarse:size-11"
              onClick={() => useDevelopUiStore.getState().setMobilePhotoInfoOpen(true)}
              icon={<Info />}
            />
          </IconTooltip>
        </span>
      </div>
      <div
        ref={scrollRef}
        className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-2 pt-0.5 pb-0.5"
      >
        {/* A wide sheet (tablet portrait) keeps its controls a readable width. */}
        <div className="mx-auto w-full max-w-xl">{children}</div>
      </div>
    </section>
  )
}
