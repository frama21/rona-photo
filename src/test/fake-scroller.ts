import { vi } from "bun:test"
import { stubGlobal } from "./globals"

type Entry = { target: Element; contentRect: { height: number }; borderBoxSize?: Array<{ blockSize: number }> }

/** A ResizeObserver the test drives by hand: `fireResize` reports a new size for an observed element. */
class FakeResizeObserver {
  static live = new Set<FakeResizeObserver>()
  private readonly observed = new Set<Element>()
  constructor(private readonly callback: (entries: Entry[], observer: FakeResizeObserver) => void) {
    FakeResizeObserver.live.add(this)
  }
  observe(el: Element) {
    this.observed.add(el)
  }
  unobserve(el: Element) {
    this.observed.delete(el)
  }
  disconnect() {
    this.observed.clear()
    FakeResizeObserver.live.delete(this)
  }
  report(el: Element, entry: Entry) {
    if (this.observed.has(el)) this.callback([entry], this)
  }
}

/** Replaces ResizeObserver and requestAnimationFrame with versions the test steps by hand (undo with `unstubAllGlobals`). */
export function installFakeObservers() {
  FakeResizeObserver.live.clear()
  stubGlobal("ResizeObserver", FakeResizeObserver)
  let nextId = 1
  const frames = new Map<number, () => void>()
  stubGlobal("requestAnimationFrame", (cb: () => void) => {
    frames.set(nextId, cb)
    return nextId++
  })
  stubGlobal("cancelAnimationFrame", (id: number) => void frames.delete(id))
  return {
    /** Runs the animation frames asked for so far. */
    flushFrames() {
      const due = [...frames.values()]
      frames.clear()
      for (const cb of due) cb()
    },
    /** Reports a size change of `el` to every observer watching it; `size` is the row height for row observers. */
    fireResize(el: Element, size?: number) {
      const entry: Entry = {
        target: el,
        contentRect: { height: size ?? 0 },
        borderBoxSize: size === undefined ? undefined : [{ blockSize: size }]
      }
      for (const ro of [...FakeResizeObserver.live]) ro.report(el, entry)
    },
    observerCount: () => FakeResizeObserver.live.size
  }
}

/** A scroll container whose size and position the test sets (the fake DOM has no layout). */
export function makeScroller(size: { clientHeight?: number; clientWidth?: number } = {}) {
  const el = document.createElement("div")
  const props: Record<string, number> = {
    clientHeight: size.clientHeight ?? 0,
    clientWidth: size.clientWidth ?? 0,
    scrollTop: 0,
    scrollLeft: 0
  }
  for (const key of Object.keys(props)) {
    Object.defineProperty(el, key, {
      configurable: true,
      get: () => props[key],
      set: (v: number) => void (props[key] = v)
    })
  }
  const scrollTo = vi.fn<(opts: ScrollToOptions) => void>()
  el.scrollTo = scrollTo as unknown as typeof el.scrollTo
  return Object.assign(el, { scrollTo })
}
