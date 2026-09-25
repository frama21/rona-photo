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
 * has no background of its own and stays short (26vh) and compact.
 */
import { useEffect, useRef, type ReactNode } from "react"

interface MobileSheetProps {
  open: boolean
  /** Accessible name of the panel region. */
  label: string
  children: ReactNode
  /** Changes whenever the visible panel changes, so the sheet scrolls back to the top. */
  scrollKey?: string
  /** Steps aside without unmounting (e.g. while drawing Guided Upright lines), so it returns exactly as it was. */
  hidden?: boolean
}

export function MobileSheet({ open, label, children, scrollKey, hidden = false }: MobileSheetProps) {
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 })
  }, [scrollKey])

  if (!open) return null
  return (
    <section
      hidden={hidden}
      aria-label={label}
      className="animate-sheet-up flex h-[26vh] shrink-0 flex-col overflow-hidden border-t border-panel-border/40 md:hidden"
    >
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pt-0.5 pb-0.5">
        {children}
      </div>
    </section>
  )
}
