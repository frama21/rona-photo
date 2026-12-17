/** The Develop filmstrip: collapsed bar, thumbnails, selection, keyboard roving, paging and Sync controls. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { resetStore } from "@/test/store-test-utils"
import { installFakeObservers } from "@/test/fake-scroller"
import { stubGetter, unstubAllGlobals } from "@/test/globals"
import { useAppStore } from "@/app/stores"
import { DESKTOP_QUERY } from "@/app/config"

const thumbs = new Map<string, string>()
await mockModule("@/shared/services/catalog", real => ({
  ...real,
  useThumbnail: (image: { id: string }) => thumbs.get(image.id) ?? null
}))

const { Filmstrip } = await import("../../Filmstrip")
const { useEditorStore } = await import("../../../../stores")

const scrollBy = vi.fn<(o: ScrollToOptions) => void>()
const scrollTo = vi.fn<(o: ScrollToOptions) => void>()
const realScrollBy = HTMLElement.prototype.scrollBy
const realScrollTo = HTMLElement.prototype.scrollTo
const mediaListeners = new Set<(e: { matches: boolean }) => void>()

/** Phone or desktop layout, and the width the strip reports. */
function setup(opts: { desktop?: boolean; width?: number } = {}): void {
  const { desktop = true, width = 600 } = opts
  installFakeObservers()
  stubGetter(HTMLElement.prototype, "clientWidth", () => width)
  stubGetter(window, "matchMedia", () => (query: string) => ({
    media: query,
    matches: query === DESKTOP_QUERY ? desktop : false,
    addEventListener: (_: string, l: (e: { matches: boolean }) => void) => mediaListeners.add(l),
    removeEventListener: (_: string, l: (e: { matches: boolean }) => void) => mediaListeners.delete(l)
  }))
}
const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`)
const options = () => [...document.querySelectorAll<HTMLElement>('[role="option"]')]
const option = (id: string) => document.querySelector<HTMLElement>(`[data-image-id="${id}"]`)!
const app = () => useAppStore.getState()
const active = () => app().catalog.activeImageId
const selected = () => app().catalog.selectedImageIds

beforeEach(() => {
  thumbs.clear()
  scrollBy.mockClear()
  scrollTo.mockClear()
  HTMLElement.prototype.scrollBy = scrollBy as never
  HTMLElement.prototype.scrollTo = scrollTo as never
  mediaListeners.clear()
  resetStore(ids(5))
  useEditorStore.setState(useEditorStore.getInitialState(), true)
})
afterEach(() => {
  cleanup()
  unstubAllGlobals()
  HTMLElement.prototype.scrollBy = realScrollBy
  HTMLElement.prototype.scrollTo = realScrollTo
})

describe("Filmstrip visibility", () => {
  it("collapses to a thin bar with a reopen button, and opens again", () => {
    setup()
    render(<Filmstrip />)
    expect(screen.getByRole("listbox", { name: "Filmstrip" })).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Hide filmstrip" }))
    expect(app().ui.filmstripVisible).toBe(false)
    expect(screen.queryByRole("listbox")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Show filmstrip" }))
    expect(screen.getByRole("listbox", { name: "Filmstrip" })).toBeTruthy()
  })

  it("keeps the collapsed bar clear of the bottom inset only when asked to", () => {
    setup()
    app().ui.toggleFilmstrip()
    const { container, rerender } = render(<Filmstrip />)
    expect((container.firstElementChild as HTMLElement).className).toContain("safe-area-inset-bottom")
    rerender(<Filmstrip safeAreaBottom={false} />)
    expect((container.firstElementChild as HTMLElement).className).not.toContain("safe-area-inset-bottom")
  })

  it("says so when the filter leaves no photos", () => {
    setup()
    resetStore([])
    render(<Filmstrip />)
    expect(screen.getByText("No photos match the current filter")).toBeTruthy()
    expect(options()).toHaveLength(0)
  })
})

describe("Filmstrip thumbnails", () => {
  it("shows one option per photo, named after the file, with the active one selected and the only tab stop", () => {
    setup()
    app().catalog.setActiveImage("p2")
    render(<Filmstrip />)
    expect(options().map(o => o.getAttribute("aria-label"))).toEqual(ids(5).map(id => `${id}.jpg`))
    expect(options().map(o => o.getAttribute("aria-selected"))).toEqual([
      "false",
      "false",
      "true",
      "false",
      "false"
    ])
    expect(options().map(o => o.tabIndex)).toEqual([-1, -1, 0, -1, -1])
  })

  it("makes the first photo the tab stop when none is active", () => {
    setup()
    app().catalog.setActiveImage(null as never)
    render(<Filmstrip />)
    expect(options().map(o => o.tabIndex)).toEqual([0, -1, -1, -1, -1])
  })

  it("shows the thumbnail once it is ready, a skeleton until then, and a badge for AI-enhanced photos", () => {
    setup()
    thumbs.set("p1", "blob:one")
    useAppStore.setState(
      s =>
        void (s.catalog.images[2].enhanced = {
          type: "denoise",
          strength: 30,
          sourceId: "p0",
          at: "2026-01-01T00:00:00.000Z"
        })
    )
    render(<Filmstrip />)
    expect(option("p1").querySelector("img")?.getAttribute("src")).toBe("blob:one")
    expect(option("p0").querySelector("img")).toBeNull()
    expect(option("p2").querySelector("[role='img']")).toBeTruthy()
    expect(option("p0").querySelector("[role='img']")).toBeNull()
  })

  it("draws a ring on the viewed photo and a different one on photos only in the selection", () => {
    setup()
    app().catalog.setActiveImage("p0")
    app().catalog.toggleSelection("p3")
    app().catalog.focusImage("p0")
    render(<Filmstrip />)
    const ring = (id: string) => option(id).querySelector("span[aria-hidden='true'].ring-2")?.className ?? ""
    expect(ring("p0")).toContain("ring-accent-strong")
    expect(ring("p3")).toContain("ring-border-strong")
    expect(ring("p1")).toBe("")
  })

  it("sizes cells for the layout: 72 px high on desktop, 48 px on a phone, and follows a change", () => {
    setup({ desktop: true })
    render(<Filmstrip />)
    const wrapper = () => option("p0").parentElement as HTMLElement
    expect([wrapper().style.width, wrapper().style.height]).toEqual(["108px", "72px"])
    act(() => mediaListeners.forEach(l => l({ matches: false })))
    expect([wrapper().style.width, wrapper().style.height]).toEqual(["72px", "48px"])
  })

  it("starts on the phone sizing when the desktop query does not match, and stops listening on unmount", () => {
    setup({ desktop: false })
    const { unmount } = render(<Filmstrip />)
    expect((option("p0").parentElement as HTMLElement).style.height).toBe("48px")
    expect(mediaListeners.size).toBe(1)
    unmount()
    expect(mediaListeners.size).toBe(0)
  })

  it("renders only the cells near the viewport but keeps the active photo mounted for Tab", () => {
    setup({ width: 600 })
    resetStore(ids(100))
    app().catalog.setActiveImage("p90")
    render(<Filmstrip />)
    const mounted = options()
    expect(mounted.length).toBeGreaterThan(5)
    expect(mounted.length).toBeLessThan(30)
    expect(option("p90").tabIndex).toBe(0)
    expect(option("p99")).toBeNull()
    expect(scrollTo).toHaveBeenCalled()
  })
})

describe("Filmstrip clicks", () => {
  it("makes the clicked photo active and opens it in the editor when in Develop", () => {
    setup()
    app().ui.setView("develop")
    render(<Filmstrip />)
    fireEvent.click(option("p3"))
    expect(active()).toBe("p3")
    expect(selected()).toEqual(["p3"])
    expect(useEditorStore.getState().editingImageId).toBe("p3")
  })

  it("only changes the active photo outside Develop", () => {
    setup()
    app().ui.setView("library")
    render(<Filmstrip />)
    fireEvent.click(option("p1"))
    expect(active()).toBe("p1")
    expect(useEditorStore.getState().editingImageId).toBeNull()
  })

  it("adds to the selection with Ctrl or Cmd and keeps the viewed photo", () => {
    setup()
    app().ui.setView("develop")
    app().catalog.setActiveImage("p0")
    render(<Filmstrip />)
    fireEvent.click(option("p2"), { ctrlKey: true })
    fireEvent.click(option("p4"), { metaKey: true })
    expect(selected()).toEqual(["p0", "p2", "p4"])
    expect(active()).toBe("p0")
    expect(useEditorStore.getState().editingImageId).toBeNull()
    fireEvent.click(option("p2"), { ctrlKey: true })
    expect(selected()).toEqual(["p0", "p4"])
  })

  it("Ctrl-click with no photo viewed just toggles the selection", () => {
    setup()
    app().catalog.setActiveImage(null as never)
    render(<Filmstrip />)
    fireEvent.click(option("p1"), { ctrlKey: true })
    expect(selected()).toEqual(["p1"])
  })

  it("selects the range from the viewed photo with Shift", () => {
    setup()
    app().catalog.setActiveImage("p1")
    render(<Filmstrip />)
    fireEvent.click(option("p3"), { shiftKey: true })
    expect(selected()).toEqual(["p1", "p2", "p3"])
    expect(active()).toBe("p1")
  })

  it("opens a double-clicked photo in Develop", () => {
    setup()
    app().ui.setView("library")
    render(<Filmstrip />)
    fireEvent.doubleClick(option("p2"))
    expect(active()).toBe("p2")
    expect(app().ui.view).toBe("develop")
  })
})

describe("Filmstrip keyboard", () => {
  const listbox = () => screen.getByRole("listbox", { name: "Filmstrip" })

  it("moves to the neighbour with the arrows, opens it and moves focus there", () => {
    setup()
    app().ui.setView("develop")
    app().catalog.setActiveImage("p1")
    render(<Filmstrip />)
    const stop = fireEvent.keyDown(option("p1"), { key: "ArrowRight" })
    expect(stop).toBe(false) // default prevented
    expect(active()).toBe("p2")
    expect(useEditorStore.getState().editingImageId).toBe("p2")
    expect(document.activeElement).toBe(option("p2"))
    fireEvent.keyDown(option("p2"), { key: "ArrowLeft" })
    expect(active()).toBe("p1")
    expect(document.activeElement).toBe(option("p1"))
  })

  it("stops at the ends and jumps there with Home and End", () => {
    setup()
    app().catalog.setActiveImage("p0")
    render(<Filmstrip />)
    fireEvent.keyDown(option("p0"), { key: "ArrowLeft" })
    expect(active()).toBe("p0")
    fireEvent.keyDown(option("p0"), { key: "End" })
    expect(active()).toBe("p4")
    fireEvent.keyDown(option("p4"), { key: "ArrowRight" })
    expect(active()).toBe("p4")
    fireEvent.keyDown(option("p4"), { key: "Home" })
    expect(active()).toBe("p0")
  })

  it("keeps the arrows from reaching the global previous/next-photo shortcut", () => {
    setup()
    const outer = vi.fn()
    document.addEventListener("keydown", outer)
    render(<Filmstrip />)
    fireEvent.keyDown(option("p0"), { key: "ArrowRight" })
    fireEvent.keyDown(option("p1"), { key: "x" })
    document.removeEventListener("keydown", outer)
    expect(outer).toHaveBeenCalledTimes(1)
  })

  it("leaves other keys and modified arrows alone", () => {
    setup()
    app().catalog.setActiveImage("p1")
    render(<Filmstrip />)
    for (const init of [
      { key: "a" },
      { key: "ArrowRight", ctrlKey: true },
      { key: "ArrowRight", altKey: true },
      { key: "ArrowRight", metaKey: true }
    ])
      expect(fireEvent.keyDown(listbox(), init)).toBe(true)
    expect(active()).toBe("p1")
  })

  it("ignores the keys when the strip is empty", () => {
    setup()
    resetStore([])
    render(<Filmstrip />)
    expect(fireEvent.keyDown(listbox(), { key: "Home" })).toBe(true)
  })
})

describe("Filmstrip paging buttons", () => {
  it("scroll about a screen left and right", () => {
    setup({ width: 500 })
    render(<Filmstrip />)
    fireEvent.click(screen.getByRole("button", { name: "Scroll filmstrip right" }))
    expect(scrollBy.mock.calls[0][0].left).toBe(450)
    fireEvent.click(screen.getByRole("button", { name: "Scroll filmstrip left" }))
    expect(scrollBy.mock.calls[1][0].left).toBe(-450)
  })
})

describe("Filmstrip Sync controls", () => {
  it("appear only in Develop with several photos selected", () => {
    setup()
    app().ui.setView("develop")
    const { unmount } = render(<Filmstrip />)
    expect(screen.queryByRole("button", { name: "Sync…" })).toBeNull()
    unmount()
    app().catalog.toggleSelection("p0")
    app().catalog.toggleSelection("p1")
    const second = render(<Filmstrip />)
    expect(screen.getByRole("button", { name: "Sync…" })).toBeTruthy()
    second.unmount()
    app().ui.setView("library")
    render(<Filmstrip />)
    expect(screen.queryByRole("button", { name: "Sync…" })).toBeNull()
  })

  it("open the preset-sync dialog and arm Auto sync", () => {
    setup()
    app().ui.setView("develop")
    app().catalog.selectAll(["p0", "p1"])
    render(<Filmstrip />)
    fireEvent.click(screen.getByRole("button", { name: "Sync…" }))
    expect(app().ui.presetSyncOpen).toBe(true)
    const auto = screen.getByRole("button", { name: "Auto sync" })
    expect(auto.getAttribute("aria-pressed")).toBe("false")
    fireEvent.click(auto)
    expect(app().ui.autoSync).toBe(true)
    expect(auto.getAttribute("aria-pressed")).toBe("true")
    fireEvent.click(auto)
    expect(app().ui.autoSync).toBe(false)
  })
})
