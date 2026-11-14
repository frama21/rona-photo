/**
 * Mobile inline tool panel (<md; UID §8.3).
 *
 * Not an overlay: it's a normal flex child in the Develop column, so opening it
 * shrinks the viewer and pushes the filmstrip up instead of covering them —
 * there is no backdrop and nothing dims. The `animate-sheet-up` keyframe grows
 * its height from 0, so the push reads as a smooth reveal.
 *
 * It has no header or close button: the bottom tabs and Edit tools that open it
 * also close it when tapped again, and chips replace any drill-down.
 *
 * It floats over the full-screen photo inside DevelopPage's glass bottom stack, so it
 * has no background of its own and stays short (22dvh, 9-14 rem) and compact.
 */

import { useEffect, useRef } from "react"
import type { MobileSheetProps } from "@/modules/develop/components/mobile-toolbar/types/mobile-sheet.types"

export function MobileSheet({ open, label, children, scrollKey, hidden = false }: Readonly<MobileSheetProps>) {
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 })
  }, [scrollKey])

  if (!open) return null
  return (
    <section
      hidden={hidden}
      aria-label={label}
      className="mobile-dense animate-sheet-up flex h-(--sheet-h) shrink-0 [--sheet-h:clamp(9rem,22dvh,14rem)] flex-col overflow-hidden border-t border-panel-border/40 md:hidden"
    >
      <div
        ref={scrollRef}
        className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-2 pt-0.5 pb-0.5"
      >
        {children}
      </div>
    </section>
  )
}
