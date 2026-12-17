/** The photo area (grid or Compare, plus the selection pill and the shortcut legend) and the phone's edge swipe. */
import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { act, cleanup, render, screen } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { stubGetter, unstubAllGlobals } from "@/test/globals"

await mockModule("@/shared/services/catalog", () => ({ useThumbnail: () => null }))

import { resetStore } from "@/test/store-test-utils"
import { useAppStore } from "@/app/stores"
import { LibraryMain } from "../../../components/LibraryMain"
import { LibraryEdgeSwipe } from "../../../components/LibraryEdgeSwipe"
import { useLibraryUiStore } from "../../../stores"

const catalog = () => useAppStore.getState().catalog

beforeEach(() => resetStore(["a", "b", "c"]))
afterEach(() => {
  cleanup()
  unstubAllGlobals()
})

describe("LibraryMain", () => {
  it("shows the grid, the selection pill for a selection, and the library shortcut legend", () => {
    act(() => useAppStore.setState(s => void ((s.ui.showShortcutHints = true), (s.ui.singleKeyShortcuts = true))))
    render(<LibraryMain />)
    expect(screen.getByRole("main", { name: "Photo library" })).toBeInTheDocument()
    expect(screen.getByRole("grid", { name: "Photo grid" })).toBeInTheDocument()
    expect(screen.queryByRole("toolbar") === null).toBe(true)
    expect(screen.getByRole("note").textContent).not.toBe("")
    act(() => catalog().selectImage("a"))
    expect(screen.getByRole("toolbar", { name: "Actions for the selection" })).toBeInTheDocument()
  })

  it("shows Compare instead of the grid and the selection pill when that view is on", () => {
    act(() => {
      useAppStore.setState(s => void (s.catalog.selectedImageIds = ["a", "b"]))
      catalog().setView("compare")
    })
    render(<LibraryMain />)
    expect(screen.queryByRole("grid") === null).toBe(true)
    expect(screen.queryByRole("toolbar", { name: "Actions for the selection" }) === null).toBe(true)
    expect(screen.getByLabelText("Compare mode")).toBeInTheDocument()
  })
})

describe("LibraryEdgeSwipe", () => {
  const swipe = () => {
    const touch = (type: string, ...points: Array<[number, number]>) => {
      const e = new Event(type)
      Object.defineProperty(e, "touches", { value: points.map(([clientX, clientY]) => ({ clientX, clientY })) })
      act(() => void window.dispatchEvent(e))
    }
    touch("touchstart", [5, 100])
    touch("touchmove", [70, 100])
    touch("touchmove", [140, 100])
  }
  const media = (desktop: boolean) => stubGetter(window, "matchMedia", () => () => ({ matches: desktop }))

  beforeEach(() => useLibraryUiStore.getState().setMobileSidebarOpen(false))

  it("opens the catalog drawer on a phone", () => {
    media(false)
    const { container } = render(<LibraryEdgeSwipe />)
    swipe()
    expect(useLibraryUiStore.getState().mobileSidebarOpen).toBe(true)
    expect(container.innerHTML).toBe("")
  })

  it("does nothing in the desktop layout", () => {
    media(true)
    render(<LibraryEdgeSwipe />)
    swipe()
    expect(useLibraryUiStore.getState().mobileSidebarOpen).toBe(false)
  })
})
