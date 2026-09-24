/**
 * Roving tabindex for composite widgets (toolbars now; grid and filmstrip in WP-3.2): one item in the tab order, the
 * arrow keys move focus among the rest (SRS-CTL-018, WCAG 2.1.1). DOM-based, so it works with any markup: mark items
 * with `data-roving-item` and spread the returned props on the container.
 */
import { useCallback, useEffect, useRef, type FocusEvent, type KeyboardEvent } from "react"

export interface RovingOptions {
  orientation?: "horizontal" | "vertical"
  /** Wrap from the last item to the first and back. */
  loop?: boolean
}

const ITEM = "[data-roving-item]"

/**
 * Roving focus for a toolbar or tab-like group: arrows move between the group's focusable items, Home/End jump to the ends, and Tab leaves the group.
 * @returns A ref for the container plus its keydown and focus handlers.
 */
export function useRovingFocus<T extends HTMLElement = HTMLDivElement>({
  orientation = "horizontal",
  loop = true
}: RovingOptions = {}) {
  const ref = useRef<T>(null)
  const active = useRef(0)

  const items = useCallback(
    () =>
      Array.from(ref.current?.querySelectorAll<HTMLElement>(ITEM) ?? []).filter(
        el => !el.hasAttribute("disabled") && el.getAttribute("aria-disabled") !== "true"
      ),
    []
  )

  const sync = useCallback(() => {
    const list = items()
    const current = Math.min(active.current, list.length - 1)
    list.forEach((el, i) => (el.tabIndex = i === current ? 0 : -1))
  }, [items])

  // Items come and go (disabled states, conditional tools): re-assert the single tab stop after every render.
  useEffect(sync)

  const onFocus = useCallback(
    (e: FocusEvent<T>) => {
      const i = items().indexOf(e.target as HTMLElement)
      if (i >= 0) {
        active.current = i
        sync()
      }
    },
    [items, sync]
  )

  const onKeyDown = useCallback(
    (e: KeyboardEvent<T>) => {
      const next = orientation === "vertical" ? "ArrowDown" : "ArrowRight"
      const prev = orientation === "vertical" ? "ArrowUp" : "ArrowLeft"
      if (![next, prev, "Home", "End"].includes(e.key)) return
      const list = items()
      const from = list.indexOf(e.target as HTMLElement)
      if (from < 0 || list.length === 0) return
      e.preventDefault()
      let to = from
      if (e.key === "Home") to = 0
      else if (e.key === "End") to = list.length - 1
      else if (e.key === next) to = from + 1 >= list.length ? (loop ? 0 : from) : from + 1
      else to = from - 1 < 0 ? (loop ? list.length - 1 : from) : from - 1
      list[to].focus()
    },
    [items, loop, orientation]
  )

  return { ref, onKeyDown, onFocus }
}
