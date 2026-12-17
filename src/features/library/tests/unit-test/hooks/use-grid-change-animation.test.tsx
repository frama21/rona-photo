/** A filter, sort or removal glides, fades in or fades out; scrolling, resizing, bulk changes and reduced motion do not. */
import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { renderHook } from "@testing-library/react"
import { stubGetter, unstubAllGlobals } from "@/test/globals"
import { useGridChangeAnimation } from "../../../hooks"
import { GAP, PADDING } from "../../../components/grid/constants"
import { MAX_ANIMATED, MAX_GHOSTS } from "../../../constants"
import type { GridAnimationParams } from "../../../types"

const COL_WIDTH = 100
const ROW_HEIGHT = 100

interface Call {
  el: HTMLElement
  keyframes: Keyframe[]
  options: KeyframeAnimationOptions
  animation: { onfinish: (() => void) | null; oncancel: (() => void) | null }
}
let calls: Call[]
let scroll: HTMLDivElement
let grid: HTMLDivElement

const showCells = (ids: string[]) => {
  grid.replaceChildren(
    ...ids.map(id => {
      const el = document.createElement("div")
      el.dataset.cellId = id
      el.textContent = id
      return el
    })
  )
}
const params = (ids: string[], over: Partial<GridAnimationParams> = {}): GridAnimationParams => {
  const columns = over.columns ?? 1
  return {
    scrollRef: { current: scroll },
    gridRef: { current: grid },
    rows: Array.from({ length: Math.ceil(ids.length / columns) }, (_, index) => ({ index })),
    visibleIds: ids,
    columns,
    colWidth: COL_WIDTH,
    rowHeight: ROW_HEIGHT,
    ...over
  }
}
/** Renders `first`, then the same grid showing `second`; returns what animated on the second render. */
const change = (first: string[], second: string[], over: Partial<GridAnimationParams> = {}, mid?: () => void) => {
  showCells(first)
  const hook = renderHook((p: GridAnimationParams) => useGridChangeAnimation(p), {
    initialProps: params(first, over)
  })
  expect(calls).toHaveLength(0)
  mid?.()
  showCells(second)
  hook.rerender(params(second, over))
  return hook
}
const animated = (id: string) => calls.filter(c => c.el.dataset.cellId === id)

beforeEach(() => {
  calls = []
  scroll = document.createElement("div")
  grid = document.createElement("div")
  scroll.append(grid)
  document.body.append(scroll)
  Object.defineProperty(scroll, "clientHeight", { configurable: true, value: 100 })
  stubGetter(HTMLElement.prototype, "animate", function (this: HTMLElement) {
    return (keyframes: Keyframe[], options: KeyframeAnimationOptions) => {
      const animation = { onfinish: null, oncancel: null }
      calls.push({ el: this, keyframes, options, animation })
      return animation
    }
  })
})
afterEach(() => {
  unstubAllGlobals()
  delete document.documentElement.dataset.reduceMotion
  scroll.remove()
})

describe("useGridChangeAnimation — cells that move", () => {
  it("glides a cell from its old place to its new one (FLIP) with the motion tokens", () => {
    change(["a", "b"], ["b", "a"], { columns: 2 })
    const step = COL_WIDTH + GAP
    expect(animated("a")[0]!.keyframes).toEqual([
      { transform: `translate(${-step}px, 0px)` },
      { transform: "none" }
    ])
    expect(animated("b")[0]!.keyframes).toEqual([
      { transform: `translate(${step}px, 0px)` },
      { transform: "none" }
    ])
    expect(animated("a")[0]!.options).toMatchObject({ duration: 180, fill: "backwards" })
  })

  it("fades a cell in instead of gliding when it comes from far off screen", () => {
    const ids = ["a", "b", "c", "d", "e", "f"]
    change(ids, ["b", "c", "d", "e", "f", "a"])
    expect(animated("a")[0]!.keyframes).toEqual([{ opacity: 0 }, { opacity: 1 }])
    expect(animated("b")[0]!.keyframes[0]).toHaveProperty("transform", `translate(0px, ${ROW_HEIGHT + GAP}px)`)
  })

  it("skips a moved cell that is not rendered", () => {
    showCells(["a", "b"])
    const hook = renderHook((p: GridAnimationParams) => useGridChangeAnimation(p), {
      initialProps: params(["a", "b"])
    })
    showCells(["a"]) // b's node is gone, though the list still says it moved
    hook.rerender(params(["b", "a"]))
    expect(animated("a")).toHaveLength(1)
    expect(calls).toHaveLength(1)
  })
})

describe("useGridChangeAnimation — cells that appear and disappear", () => {
  it("fades in the cell that took the place of a removed one and fades the removed one out as a ghost", () => {
    change(["a", "b", "c"], ["a", "c", "d"])
    expect(animated("d")[0]!.keyframes).toEqual([
      { opacity: 0, transform: "scale(0.92)" },
      { opacity: 1, transform: "none" }
    ])
    const ghost = calls.find(c => c.el.getAttribute("aria-hidden") === "true")!
    expect(ghost.el.parentElement).toBe(scroll)
    expect(ghost.el.textContent).toBe("b")
    expect(ghost.el.hasAttribute("data-cell-id")).toBe(false)
    expect(ghost.el.inert).toBe(true)
    expect(ghost.el.style).toMatchObject({
      position: "absolute",
      left: `${PADDING}px`,
      top: `${PADDING + ROW_HEIGHT + GAP}px`,
      width: `${COL_WIDTH}px`,
      height: `${ROW_HEIGHT}px`,
      pointerEvents: "none"
    })
    expect(ghost.keyframes[1]).toEqual({ opacity: 0, transform: "scale(0.92)" })
  })

  it("takes the ghost off when it finished, or when its animation was cancelled", () => {
    change(["a", "b", "c"], ["a", "c", "d"])
    const ghost = calls.find(c => c.el.getAttribute("aria-hidden") === "true")!
    ghost.animation.onfinish!()
    expect(ghost.el.isConnected).toBe(false)

    calls = []
    change(["a", "b", "c"], ["a", "c", "d"])
    const second = calls.find(c => c.el.getAttribute("aria-hidden") === "true")!
    expect(second.el.isConnected).toBe(true)
    second.animation.oncancel!()
    expect(second.el.isConnected).toBe(false)
  })

  it("lets a bigger removal just disappear", () => {
    const ids = Array.from({ length: MAX_GHOSTS + 2 }, (_, i) => `p${i}`)
    change(ids, ["x", ...ids.slice(MAX_GHOSTS + 1)])
    expect(scroll.querySelectorAll("[aria-hidden=true]")).toHaveLength(0)
  })

  it("leaves a removed photo alone when its cell was not rendered", () => {
    grid.replaceChildren()
    const hook = renderHook((p: GridAnimationParams) => useGridChangeAnimation(p), {
      initialProps: params(["a", "b"])
    })
    showCells(["a", "c"])
    hook.rerender(params(["a", "c"]))
    expect(scroll.querySelectorAll("[aria-hidden=true]")).toHaveLength(0)
    expect(animated("c")).toHaveLength(1)
  })
})

describe("useGridChangeAnimation — changes that never animate", () => {
  it("does not animate when the list is the same array (a plain re-render)", () => {
    showCells(["a", "b"])
    const p = params(["a", "b"])
    const hook = renderHook((q: GridAnimationParams) => useGridChangeAnimation(q), { initialProps: p })
    hook.rerender({ ...p })
    expect(calls).toHaveLength(0)
  })

  it("does not animate a resize or a different thumbnail size", () => {
    showCells(["a", "b"])
    const hook = renderHook((p: GridAnimationParams) => useGridChangeAnimation(p), {
      initialProps: params(["a", "b"])
    })
    showCells(["b", "a"])
    hook.rerender(params(["b", "a"], { colWidth: COL_WIDTH + 20 }))
    expect(calls).toHaveLength(0)
  })

  it("does not animate scrolling", () => {
    change(["a", "b"], ["b", "a"], {}, () => {
      scroll.scrollTop = 300
    })
    expect(calls).toHaveLength(0)
  })

  it("does not animate with reduced motion", () => {
    document.documentElement.dataset.reduceMotion = "true"
    change(["a", "b"], ["b", "a"])
    expect(calls).toHaveLength(0)
  })

  it("does not animate a bulk change", () => {
    const ids = Array.from({ length: MAX_ANIMATED + 2 }, (_, i) => `p${i}`)
    change(ids, [...ids].reverse())
    expect(calls).toHaveLength(0)
  })

  it("does nothing without a grid", () => {
    const hook = renderHook((p: GridAnimationParams) => useGridChangeAnimation(p), {
      initialProps: params(["a"], { gridRef: { current: null } })
    })
    hook.rerender(params(["b"], { gridRef: { current: null } }))
    expect(calls).toHaveLength(0)
  })
})
