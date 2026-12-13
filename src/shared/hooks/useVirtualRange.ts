/** React binding of the virtualisation core: tracks scroll offset and viewport size of one scroll element. */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react"
import { computeRange, offsetOf, scrollOffsetFor } from "@/shared/helpers/virtual-list.helpers"
import type { Align } from "@/shared/types/virtual-list.types"
import type { VirtualItem } from "@/shared/types/use-virtual-range.types"

import { savedOffsets } from "@/shared/services/virtual-offsets.service"
import { scrollBehavior } from "@/shared/helpers/motion.helpers"

/**
 * Virtualises a scroll container: tracks its scroll position and size and returns only the items to render.
 * @param opts - What to virtualise.
 * @param opts.scrollRef - The scroll container.
 * @param opts.count - Number of items.
 * @param opts.itemSize - Item size along the scroll axis including the gap after it.
 * @param opts.overscan - Extra items rendered on each side of the viewport.
 * @param opts.horizontal - Scroll horizontally instead of vertically.
 * @param opts.restoreKey - Saves and restores the scroll position under this key.
 * @returns The visible items, the total size, and a function that scrolls an index into view.
 */
export function useVirtualRange(opts: {
  scrollRef: RefObject<HTMLElement | null>
  count: number
  /** Item size along the scroll axis including the gap after it. */
  itemSize: number
  overscan: number
  horizontal?: boolean
  /** When set, the scroll position is restored on mount and saved on scroll under this key (SRS-LIB-003). */
  restoreKey?: string
}) {
  const { scrollRef, count, itemSize, overscan, horizontal = false, restoreKey } = opts
  const [offset, setOffset] = useState(() => (restoreKey ? (savedOffsets.get(restoreKey) ?? 0) : 0))
  const [viewport, setViewport] = useState(0)
  const rafRef = useRef(0)
  /** Saved offset not yet applied: the content is too short to reach it until the first real measurement. */
  const pendingRestore = useRef<number | null>(null)

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    /**
     * The current scroll offset along the axis.
     * @returns The offset in pixels.
     */
    const read = () => (horizontal ? el.scrollLeft : el.scrollTop)
    /**
     * The viewport size along the axis.
     * @returns The size in pixels.
     */
    const size = () => (horizontal ? el.clientWidth : el.clientHeight)
    setViewport(size())
    pendingRestore.current = restoreKey ? (savedOffsets.get(restoreKey) ?? null) : null
    setOffset(read())

    /** Records the user's scroll position once per frame (ignoring hidden elements). */
    const onScroll = () => {
      // A hidden element (React Suspense parks the old screen with display:none while the next one loads) reports a
      // scroll to 0; that is not the user scrolling and must neither cancel a restore nor overwrite the saved offset.
      if (size() === 0) return
      pendingRestore.current = null // the user took over
      cancelAnimationFrame(rafRef.current)
      rafRef.current = requestAnimationFrame(() => {
        const o = read()
        setOffset(o)
        if (restoreKey) savedOffsets.set(restoreKey, o)
      })
    }
    el.addEventListener("scroll", onScroll, { passive: true })
    const ro = new ResizeObserver(() => setViewport(size()))
    ro.observe(el)
    return () => {
      cancelAnimationFrame(rafRef.current)
      el.removeEventListener("scroll", onScroll)
      ro.disconnect()
    }
  }, [scrollRef, horizontal, restoreKey])

  const totalSize = count > 0 && itemSize > 0 ? count * itemSize : 0
  useLayoutEffect(() => {
    const el = scrollRef.current
    const target = pendingRestore.current
    if (!el || target === null || viewport <= 0 || totalSize < target + viewport) return
    if (horizontal) el.scrollLeft = target
    else el.scrollTop = target
    pendingRestore.current = null
    setOffset(target)
  }, [scrollRef, horizontal, totalSize, viewport])

  const range = useMemo(
    () => computeRange({ count, itemSize, scrollOffset: offset, viewportSize: viewport, overscan }),
    [count, itemSize, offset, viewport, overscan]
  )

  const items = useMemo<VirtualItem[]>(
    () =>
      range.end < range.start
        ? []
        : Array.from({ length: range.end - range.start + 1 }, (_, k) => {
            const index = range.start + k
            return { index, start: offsetOf(index, itemSize) }
          }),
    [range.start, range.end, itemSize]
  )

  const scrollToIndex = useCallback(
    (index: number, align: Align = "auto") => {
      const el = scrollRef.current
      if (!el) return
      const current = horizontal ? el.scrollLeft : el.scrollTop
      const target = scrollOffsetFor(index, {
        itemSize,
        viewportSize: horizontal ? el.clientWidth : el.clientHeight,
        scrollOffset: current,
        count,
        align
      })
      if (target === current) return
      // A step to a neighbour glides; a long jump (Home/End/Page) lands at once, a glide across a whole catalogue would crawl.
      const viewport = horizontal ? el.clientWidth : el.clientHeight
      const behavior = Math.abs(target - current) <= viewport * 2 ? scrollBehavior() : "auto"
      el.scrollTo(horizontal ? { left: target, behavior } : { top: target, behavior })
    },
    [scrollRef, itemSize, count, horizontal]
  )

  return { items, totalSize: range.totalSize, scrollToIndex }
}
