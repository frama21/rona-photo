/** The grid toolbar: thumbnail size, sort field and direction, selection summary, view mode, phone select mode. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { resetStore } from "@/test/store-test-utils"
import { useAppStore } from "@/app/stores"
import { GridToolbar } from "../../../components/grid/GridToolbar"
import { useLibraryUiStore } from "../../../stores"

const catalog = () => useAppStore.getState().catalog
const select = (...ids: string[]) =>
  act(() => {
    catalog().clearSelection()
    for (const id of ids) catalog().toggleSelection(id)
  })

beforeEach(() => {
  resetStore(["a", "b", "c", "d", "e"])
  useLibraryUiStore.getState().setSelectionMode(false)
  useLibraryUiStore.getState().setMobileSidebarOpen(false)
  vi.useFakeTimers()
  vi.spyOn(window, "requestAnimationFrame").mockImplementation(
    cb => setTimeout(() => cb(0), 16) as unknown as number
  )
  vi.spyOn(window, "cancelAnimationFrame").mockImplementation(id => clearTimeout(id))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

/** Picks an option of an open Base UI select: the item commits on a click that follows a pointer press. */
const choose = (name: string) => {
  const option = screen.getByRole("option", { name })
  fireEvent.pointerDown(option)
  fireEvent.click(option)
}
const openSort = () => fireEvent.click(screen.getByRole("combobox", { name: "Sort by" }))
const optionNames = () => screen.getAllByRole("option").map(o => o.textContent)

describe("GridToolbar sorting", () => {
  it("shows the current sort field and changes it from the list (desktop options)", () => {
    act(() => catalog().setSort({ field: "fileName" }))
    render(<GridToolbar isDesktop />)
    expect(screen.getByRole("combobox", { name: "Sort by" }).textContent).toContain("File name")
    openSort()
    expect(optionNames()).toEqual(["Capture date", "Import date", "File name", "Rating", "Edit time"])
    choose("Rating")
    expect(catalog().sort.field).toBe("rating")
  })

  it("offers manual order only inside a collection", () => {
    act(() => catalog().setFilter({ collectionId: "col-1" }))
    render(<GridToolbar isDesktop />)
    openSort()
    expect(optionNames().at(-1)).toBe("Custom")
    choose("Custom")
    expect(catalog().sort.field).toBe("custom")
  })

  it("offers the shorter, relabelled list on phones, even inside a collection", () => {
    act(() => catalog().setFilter({ collectionId: "col-1" }))
    render(<GridToolbar isDesktop={false} />)
    openSort()
    expect(optionNames()).toEqual(["Creation date", "Last modified", "Import date", "File name"])
  })

  it("flips the direction, and the button says what it will do", () => {
    act(() => catalog().setSort({ direction: "asc" }))
    render(<GridToolbar isDesktop />)
    fireEvent.click(screen.getByRole("button", { name: "Sort ascending" }))
    expect(catalog().sort.direction).toBe("desc")
    fireEvent.click(screen.getByRole("button", { name: "Sort descending" }))
    expect(catalog().sort.direction).toBe("asc")
  })
})

describe("GridToolbar thumbnail size", () => {
  it("shows the size and steps through small, medium and large with the keyboard", () => {
    act(() => catalog().setGridThumbSize("medium"))
    render(<GridToolbar isDesktop />)
    const slider = screen.getByRole("slider", { name: "Thumbnail size" })
    expect(slider.getAttribute("aria-valuenow")).toBe("1")
    expect(slider.getAttribute("aria-valuetext")).toBe("medium")
    for (const [key, size] of [
      ["ArrowRight", "large"],
      ["ArrowLeft", "medium"],
      ["Home", "small"]
    ] as const) {
      fireEvent.keyDown(slider, { key })
      fireEvent.keyUp(slider, { key })
      act(() => void vi.advanceTimersByTime(20))
      expect(catalog().gridThumbSize).toBe(size)
    }
  })
})

describe("GridToolbar selection summary", () => {
  it("shows nothing about selection while none is made", () => {
    render(<GridToolbar isDesktop />)
    expect(screen.queryByRole("button", { name: "Clear selection" })).toBeNull()
  })

  it("counts the selected photos and clears them", () => {
    select("a", "b", "c")
    render(<GridToolbar isDesktop />)
    expect(screen.getByText("selected").parentElement!.textContent).toBe("3 selected")
    fireEvent.click(screen.getByRole("button", { name: "Clear selection" }))
    expect(catalog().selectedImageIds).toEqual([])
    expect(screen.queryByRole("button", { name: "Clear selection" })).toBeNull()
  })
})

describe("GridToolbar view mode", () => {
  const compareButton = () =>
    screen.getByRole("button", { name: "Compare view (select 2–4 photos)" }) as HTMLButtonElement
  const gridButton = () => screen.getByRole("button", { name: "Grid view" })

  it("compare needs two to four selected photos", () => {
    const { unmount } = render(<GridToolbar isDesktop />)
    expect(compareButton().disabled).toBe(true)
    unmount()
    select("a")
    const one = render(<GridToolbar isDesktop />)
    expect(compareButton().disabled).toBe(true)
    one.unmount()
    select("a", "b", "c", "d", "e")
    const five = render(<GridToolbar isDesktop />)
    expect(compareButton().disabled).toBe(true)
    five.unmount()
    select("a", "b")
    render(<GridToolbar isDesktop />)
    expect(compareButton().disabled).toBe(false)
  })

  it("switches between grid and compare, and keeps the view when the pressed one is clicked again", () => {
    select("a", "b")
    render(<GridToolbar isDesktop />)
    expect(gridButton().getAttribute("aria-pressed")).toBe("true")
    fireEvent.click(compareButton())
    expect(catalog().view).toBe("compare")
    expect(compareButton().getAttribute("aria-pressed")).toBe("true")
    fireEvent.click(compareButton()) // unpressing selects nothing: the view stays
    expect(catalog().view).toBe("compare")
    fireEvent.click(gridButton())
    expect(catalog().view).toBe("grid")
  })
})

describe("GridToolbar phone controls", () => {
  it("opens the catalog sidebar", () => {
    render(<GridToolbar isDesktop={false} />)
    fireEvent.click(screen.getByRole("button", { name: "Open catalog" }))
    expect(useLibraryUiStore.getState().mobileSidebarOpen).toBe(true)
  })

  it("Select enters selection mode and Cancel leaves it, clearing the selection", () => {
    render(<GridToolbar isDesktop={false} />)
    fireEvent.click(screen.getByRole("button", { name: "Select" }))
    expect(useLibraryUiStore.getState().selectionMode).toBe(true)
    select("a", "b")
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    expect(useLibraryUiStore.getState().selectionMode).toBe(false)
    expect(catalog().selectedImageIds).toEqual([])
    expect(screen.getByRole("button", { name: "Select" })).toBeInTheDocument()
  })

  it("entering selection mode keeps an existing selection", () => {
    select("a")
    render(<GridToolbar isDesktop={false} />)
    fireEvent.click(screen.getByRole("button", { name: "Select" }))
    expect(catalog().selectedImageIds).toEqual(["a"])
  })

  it("the side-panel toggle reflects the floating panel state", () => {
    render(<GridToolbar isDesktop />)
    const toggle = screen.getByRole("button", { name: "Show side panel" })
    fireEvent.click(toggle)
    expect(useAppStore.getState().ui.rightPanelFloating).toBe(true)
    expect(screen.getByRole("button", { name: "Hide side panel" }).getAttribute("aria-pressed")).toBe("true")
  })
})
