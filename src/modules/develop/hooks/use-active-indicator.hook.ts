import { useLayoutEffect, useState, type RefObject } from "react"

/**
 * Where the pressed item of a row sits, so one highlight can slide between items instead of each item filling in on its own.
 * Re-measured when the active item changes and when the row is resized.
 * @param rowRef - The row (a positioned element) holding the items.
 * @param active - Changes whenever a different item becomes the pressed one.
 * @returns The pressed item's left and width inside the row, or null before it is measured (or when none is pressed).
 */
export function useActiveIndicator(
  rowRef: RefObject<HTMLElement | null>,
  active: string
): { left: number; width: number } | null {
  const [box, setBox] = useState<{ left: number; width: number } | null>(null)
  useLayoutEffect(() => {
    const row = rowRef.current
    if (!row) return
    /** Reads the pressed item's position. */
    const measure = () => {
      const el = row.querySelector<HTMLElement>("[data-pressed],[aria-pressed=true]")
      setBox(prev => {
        const next = el ? { left: el.offsetLeft, width: el.offsetWidth } : null
        return prev && next && prev.left === next.left && prev.width === next.width ? prev : next
      })
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(row)
    return () => ro.disconnect()
  }, [rowRef, active])
  return box
}
