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
import { useT } from "@/shared/i18n"
import type { MobileSheetProps } from "@/modules/develop/components/mobile-toolbar/types/mobile-sheet.types"

export function MobileSheet({
  open,
  label,
  children,
  scrollKey,
  hidden = false,
  onClose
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
      className="mobile-dense animate-sheet-up flex h-(--sheet-h) shrink-0 [--sheet-h:clamp(9rem,22dvh,14rem)] flex-col overflow-hidden rounded-t-xl border-t border-panel-border/40 md:hidden"
    >
      <button
        type="button"
        aria-label={t("develop.mobile-sheet.close")}
        onClick={onClose}
        className="flex h-4 w-full shrink-0 items-center justify-center pointer-coarse:h-5"
      >
        <span aria-hidden="true" className="h-1 w-9 rounded-full bg-muted-foreground/50" />
      </button>
      <div
        ref={scrollRef}
        className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-2 pt-0.5 pb-0.5"
      >
        {children}
      </div>
    </section>
  )
}
