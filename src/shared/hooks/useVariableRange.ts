import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react"
import { rowOffsets, visibleRows } from "@/shared/helpers/variable-list.helpers"
import type { VariableItem } from "@/shared/types/variable-list.types"

/**
 * Virtualises a vertical list whose rows have different, unknown heights: only the rows near the viewport are rendered.
 * Each row reports its real height through `measureRef` (a ResizeObserver, so text that reflows when the width changes
 * is re-measured); until then `estimate` stands in. Rows are meant to be absolutely positioned at `start` inside a
 * container of `totalSize`.
 * @param opts - `scrollRef` (the scrolling element), `count`, `estimate(index)` (a first guess at a row's height), `overscan`, `gap`.
 * @returns The rows to render, the total height, and `measureRef(index)` to put on each rendered row.
 */
export function useVariableRange(opts: {
  scrollRef: RefObject<HTMLElement | null>
  count: number
  estimate: (index: number) => number
  overscan?: number
  gap?: number
}) {
  const { scrollRef, count, estimate, overscan = 2, gap = 0 } = opts
  const [offset, setOffset] = useState(0)
  const [viewport, setViewport] = useState(0)
  const [version, setVersion] = useState(0)
  const measured = useRef(new Map<number, number>())
  const rafRef = useRef(0)

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    setViewport(el.clientHeight)
    setOffset(el.scrollTop)
    /** Records the scroll position once per frame. */
    const onScroll = () => {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = requestAnimationFrame(() => setOffset(el.scrollTop))
    }
    el.addEventListener("scroll", onScroll, { passive: true })
    const ro = new ResizeObserver(() => setViewport(el.clientHeight))
    ro.observe(el)
    return () => {
      cancelAnimationFrame(rafRef.current)
      el.removeEventListener("scroll", onScroll)
      ro.disconnect()
    }
  }, [scrollRef])

  // One observer for every rendered row: a row's real height replaces its estimate.
  const observer = useRef<ResizeObserver | null>(null)
  useEffect(() => {
    observer.current = new ResizeObserver(entries => {
      let changed = false
      for (const e of entries) {
        const index = Number((e.target as HTMLElement).dataset.row)
        const h = Math.ceil(e.borderBoxSize?.[0]?.blockSize ?? e.contentRect.height)
        if (h > 0 && measured.current.get(index) !== h) {
          measured.current.set(index, h)
          changed = true
        }
      }
      if (changed) setVersion(v => v + 1)
    })
    return () => observer.current?.disconnect()
  }, [])

  const measureRef = useCallback(
    (index: number) => (el: HTMLElement | null) => {
      if (!el) return
      el.dataset.row = String(index)
      observer.current?.observe(el)
    },
    []
  )

  const offsets = useMemo(
    () =>
      rowOffsets(
        Array.from({ length: count }, (_, i) => measured.current.get(i) ?? estimate(i)),
        gap
      ),
    // `version` is the signal that a measurement changed (the map is a ref).
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    [count, estimate, gap, version]
  )
  const range = useMemo(
    () => visibleRows(offsets, offset, viewport, overscan),
    [offsets, offset, viewport, overscan]
  )
  const items = useMemo<VariableItem[]>(
    () =>
      range.end < range.start
        ? []
        : Array.from({ length: range.end - range.start + 1 }, (_, k) => ({
            index: range.start + k,
            start: offsets[range.start + k]
          })),
    [range, offsets]
  )
  return { items, totalSize: Math.max(0, offsets[count] - (count > 0 ? gap : 0)), measureRef }
}
