/**
 * Mobile inline tool panel (<md; UID §8.3).
 *
 * A docked, non-modal sheet: the first child of the glass bottom stack over the photo, so there is no backdrop and
 * nothing dims. The `animate-sheet-up` keyframe slides it up with the sheet curve (transform and opacity, never height).
 *
 * It has no header or close button: the bottom tabs and Edit tools that open it
 * also close it when tapped again, and chips replace any drill-down.
 *
 * It floats over the full-screen photo inside DevelopPage's glass bottom stack, so it has no background of its own;
 * its height follows its content up to 40dvh. No head (design guide Dialog, RONA, the 14 November look): Undo, Redo
 * and Info live in the top bar.
 */

import { useEffect, useRef } from "react"
import type { MobileSheetProps } from "@/features/develop/components/MobileToolbar/types"

export function MobileSheet({
  open,
  label,
  children,
  scrollKey,
  hidden = false,
  onClose
}: Readonly<MobileSheetProps>) {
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
      className="mobile-dense animate-sheet-up flex max-h-[40dvh] shrink-0 flex-col [@media(max-height:759px)]:max-h-[35dvh] overflow-hidden border-t border-panel-border/40 md:hidden"
    >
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
