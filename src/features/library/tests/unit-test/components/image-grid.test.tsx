/** The virtualised library grid: empty states, layout from the container width, keyboard navigation, selection hygiene. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { stubGetter, unstubAllGlobals } from "@/test/globals"

await mockModule("@/shared/services/catalog", () => ({ useThumbnail: () => null }))

import { resetStore } from "@/test/store-test-utils"
import { useAppStore } from "@/app/stores"
import { getAnnouncerState, resetAnnouncer } from "@/shared/components/a11y/services"
import { ImageGrid } from "../../../components/grid"
import { useLibraryUiStore } from "../../../stores"
import { SELECTION_BAR_SPACE } from "../../../components/grid/constants"

const catalog = () => useAppStore.getState().catalog
const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${String(i + 1).padStart(2, "0")}`)

interface FakeObserver {
  callback: ResizeObserverCallback
  live: boolean
}
let observers: FakeObserver[]
let desktop: boolean
let mediaListeners: Set<(e: { matches: boolean }) => void>
let scrollTo: ReturnType<typeof vi.fn>
let containerWidth: number

/** Stubs the layout the fake DOM lacks: container size, resize observation, the desktop media query and scrolling. */
function stubLayout(width = 800, height = 400) {
  containerWidth = width
  stubGetter(HTMLElement.prototype, "clientWidth", () => containerWidth)
  stubGetter(HTMLElement.prototype, "clientHeight", () => height)
  scrollTo = vi.fn()
  stubGetter(HTMLElement.prototype, "scrollTo", () => scrollTo)
  stubGetter(
    globalThis,
    "ResizeObserver",
    () =>
      class {
        private readonly entry: FakeObserver
        constructor(callback: ResizeObserverCallback) {
          this.entry = { callback, live: true }
          observers.push(this.entry)
        }
        observe() {}
        unobserve() {}
        disconnect() {
          this.entry.live = false
        }
      }
  )
  stubGetter(window, "matchMedia", () => (query: string) => ({
    media: query,
    matches: desktop,
    onchange: null,
    addEventListener: (_: string, l: (e: { matches: boolean }) => void) => mediaListeners.add(l),
    removeEventListener: (_: string, l: (e: { matches: boolean }) => void) => mediaListeners.delete(l),
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false
  }))
}
const resizeTo = (width: number) =>
  act(() => {
    containerWidth = width
    for (const o of observers)
      if (o.live) o.callback([{ contentRect: { width } } as ResizeObserverEntry], {} as ResizeObserver)
  })
const cells = () => [...document.querySelectorAll<HTMLElement>('[role="gridcell"]')]
const cellIds = () => cells().map(c => c.dataset.imageId)
const grid = () => screen.getByRole("grid", { name: "Photo grid" })
const colcount = () => Number(grid().getAttribute("aria-colcount"))

beforeEach(() => {
  observers = []
  desktop = true
  mediaListeners = new Set()
  stubLayout()
  resetStore(ids(40))
  useAppStore.setState(s => void (s.catalog.sort = { field: "fileName", direction: "asc" }))
  useLibraryUiStore.getState().setSelectionMode(false)
  resetAnnouncer()
})
afterEach(() => {
  cleanup()
  unstubAllGlobals()
})

describe("ImageGrid — empty states", () => {
  it("invites an import when the catalog has no photos, and the button opens the import dialog", () => {
    resetStore([])
    render(<ImageGrid />)
    expect(screen.getByText("Import photos to get started")).toBeInTheDocument()
    expect(screen.queryByRole("grid") === null).toBe(true)
    fireEvent.click(screen.getByRole("button", { name: "Import photos" }))
    expect(useAppStore.getState().ui.importDialogOpen).toBe(true)
  })

  it("says nothing matches when the filter hides every photo, and Reset filters brings them back", () => {
    act(() => catalog().setFilter({ search: "zzz-no-such-photo" }))
    render(<ImageGrid />)
    expect(screen.getByText("No photos match")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Reset filters" }))
    expect(catalog().filter.search).toBe("")
    expect(cells().length).toBeGreaterThan(0)
  })

  it("explains an empty collection instead of offering a reset", () => {
    const id = catalog().createCollection("Empty")
    act(() => catalog().setFilter({ collectionId: id }))
    render(<ImageGrid />)
    expect(screen.getByText("This collection is empty")).toBeInTheDocument()
    expect(screen.getByText("Drag photos here or use Add to collection.")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Reset filters" }) === null).toBe(true)
  })
})

describe("ImageGrid — layout", () => {
  it("renders only the rows near the viewport and reports the grid's size", () => {
    render(<ImageGrid />)
    const columns = colcount()
    expect(columns).toBeGreaterThanOrEqual(2)
    expect(Number(grid().getAttribute("aria-rowcount"))).toBe(Math.ceil(40 / columns))
    expect(cells().length).toBeLessThan(40)
    expect(cellIds().slice(0, 2)).toEqual(["p01", "p02"])
    expect(cells()[0].getAttribute("aria-colindex")).toBe("1")
  })

  it("follows the container width, with smaller cells on a narrow one", () => {
    useAppStore.setState(s => void (s.catalog.gridThumbSize = "small"))
    render(<ImageGrid />)
    const wide = colcount()
    resizeTo(600)
    expect(colcount()).toBeGreaterThan(wide) // narrower, yet more columns: the phone cell target applies
  })

  it("keeps room under the last row for the selection bar on desktop only", () => {
    render(<ImageGrid />)
    const height = () => parseFloat(grid().style.height)
    const bare = height()
    act(() => catalog().selectImage("p01"))
    expect(height()).toBe(bare + SELECTION_BAR_SPACE)
    act(() => mediaListeners.forEach(l => l({ matches: false })))
    expect(height()).toBe(bare)
  })

  it("stops watching the container and the media query when it unmounts", () => {
    const { unmount } = render(<ImageGrid />)
    expect(mediaListeners.size).toBe(1)
    unmount()
    expect(mediaListeners.size).toBe(0)
    expect(observers.every(o => !o.live)).toBe(true)
  })

  it("makes cells draggable only while a collection is ordered by hand", () => {
    const id = catalog().createCollection("Hand")
    catalog().addToCollection(["p01", "p02", "p03"], id)
    act(() => catalog().setFilter({ collectionId: id }))
    const { unmount } = render(<ImageGrid />)
    expect(cells()[0].getAttribute("draggable")).toBe("false")
    unmount()
    act(() => useAppStore.setState(s => void (s.catalog.sort = { field: "custom", direction: "asc" })))
    render(<ImageGrid />)
    expect(cells().map(c => c.getAttribute("draggable"))).toEqual(["true", "true", "true"])
  })
})

describe("ImageGrid — keyboard", () => {
  it("keeps one cell in the tab order and moves it, with focus, along the arrows", () => {
    render(<ImageGrid />)
    expect(
      cells()
        .filter(c => c.tabIndex === 0)
        .map(c => c.dataset.imageId)
    ).toEqual(["p01"])
    fireEvent.keyDown(cells()[0], { key: "ArrowRight" })
    expect(document.activeElement?.getAttribute("data-image-id")).toBe("p02")
    expect(
      cells()
        .filter(c => c.tabIndex === 0)
        .map(c => c.dataset.imageId)
    ).toEqual(["p02"])
    fireEvent.keyDown(cells()[1], { key: "ArrowDown" })
    expect(document.activeElement?.getAttribute("data-image-id")).toBe(`p0${colcount() + 2}`)
  })

  it("extends the selection with Shift+arrow", () => {
    render(<ImageGrid />)
    act(() => catalog().selectImage("p01"))
    fireEvent.keyDown(cells()[0], { key: "ArrowRight", shiftKey: true })
    fireEvent.keyDown(cells()[1], { key: "ArrowRight", shiftKey: true })
    expect(catalog().selectedImageIds).toEqual(["p01", "p02", "p03"])
  })

  it("ignores keys with Alt, Ctrl or Cmd, and keys that do not move focus", () => {
    render(<ImageGrid />)
    for (const mods of [{ altKey: true }, { ctrlKey: true }, { metaKey: true }])
      fireEvent.keyDown(cells()[0], { key: "ArrowRight", ...mods })
    fireEvent.keyDown(cells()[0], { key: "x" })
    expect(
      cells()
        .filter(c => c.tabIndex === 0)
        .map(c => c.dataset.imageId)
    ).toEqual(["p01"])
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it("jumps to the last photo with End, keeping its far-away row mounted and scrolling to it", () => {
    render(<ImageGrid />)
    fireEvent.keyDown(cells()[0], { key: "End" })
    expect(scrollTo).toHaveBeenCalled()
    const last = cells().find(c => c.dataset.imageId === "p40")
    expect(last?.tabIndex).toBe(0)
    expect<unknown>(document.activeElement).toBe(last)
  })

  it("does not let the arrow keys reach the global previous/next photo handler", () => {
    const outer = vi.fn()
    document.addEventListener("keydown", outer)
    render(<ImageGrid />)
    fireEvent.keyDown(cells()[0], { key: "ArrowRight" })
    document.removeEventListener("keydown", outer)
    expect(outer).not.toHaveBeenCalled()
  })
})

describe("ImageGrid — selection and announcements", () => {
  it("drops a selection that a filter has pushed out of view", () => {
    render(<ImageGrid />)
    act(() => catalog().selectImage("p05"))
    act(() => catalog().setFilter({ search: "p10" }))
    expect(catalog().selectedImageIds).toEqual([])
  })

  it("keeps a selection that is still visible after a filter change", () => {
    render(<ImageGrid />)
    act(() => catalog().selectImage("p10"))
    act(() => catalog().setFilter({ search: "p10" }))
    expect(catalog().selectedImageIds).toEqual(["p10"])
  })

  it("tells screen readers how many photos a filter left, but not on first render", () => {
    render(<ImageGrid />)
    expect(getAnnouncerState().polite).toBe("")
    act(() => catalog().setFilter({ search: "p10" }))
    expect(getAnnouncerState().polite).toBe("1 photo shown")
  })

  it("announces that no photo matches when a filter leaves none", () => {
    render(<ImageGrid />)
    act(() => catalog().setFilter({ search: "nothing-like-this" }))
    expect(getAnnouncerState().polite).toBe("No photos match")
  })
})
