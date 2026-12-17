/** The left catalog sidebar: the desktop column and the phone drawer, with their closing rules. */
import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { resetStore } from "@/test/store-test-utils"
import { useAppStore } from "@/app/stores"
import { request } from "@/shared/events"
import { CatalogSidebar } from "../../../components/sidebar/CatalogSidebar"
import { useLibraryUiStore } from "../../../stores"

const catalog = () => useAppStore.getState().catalog
const ui = () => useLibraryUiStore.getState()
const setSidebar = (open: boolean) => act(() => void useAppStore.setState(s => void (s.ui.sidebarOpen = open)))
const openDrawer = (open = true) => act(() => ui().setMobileSidebarOpen(open))
const drawer = () => screen.queryByRole("dialog", { name: "Catalog" })
const escape = (init: KeyboardEventInit = {}) => {
  const e = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true, ...init })
  act(() => void document.dispatchEvent(e))
}

beforeEach(() => {
  resetStore(["a", "b", "c"])
  catalog().createCollection("Trips")
  setSidebar(true)
  openDrawer(false)
})
afterEach(cleanup)

describe("CatalogSidebar — desktop column", () => {
  it("renders nothing when both the column and the drawer are closed", () => {
    setSidebar(false)
    const { container } = render(<CatalogSidebar />)
    expect(container.innerHTML).toBe("")
  })

  it("lists All photos with the photo count and the sections below it", () => {
    render(<CatalogSidebar />)
    const aside = screen.getByRole("complementary", { name: "Catalog sidebar" })
    expect(within(aside).getByRole("button", { name: /All photos/ }).textContent).toBe("All photos3")
    expect(
      within(aside)
        .getByRole("button", { name: /All photos/ })
        .getAttribute("aria-current")
    ).toBe("true")
    expect(within(aside).getByText("Catalog")).toBeInTheDocument()
    expect(within(aside).getByText("Trips")).toBeInTheDocument()
    expect(within(aside).getByText("Filters")).toBeInTheDocument()
    expect(drawer() === null).toBe(true)
  })

  it("shows a collection as the active filter, and All photos clears it", () => {
    render(<CatalogSidebar />)
    const trips = screen.getByRole("button", { name: /^Trips/ })
    fireEvent.click(trips)
    expect(catalog().filter.collectionId).toBe(catalog().collections[0].id)
    expect(trips.getAttribute("aria-current")).toBe("true")
    expect(screen.getByRole("button", { name: /All photos/ }).getAttribute("aria-current")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: /All photos/ }))
    expect(catalog().filter.collectionId).toBeNull()
    expect(trips.getAttribute("aria-current")).toBeNull()
  })
})

describe("CatalogSidebar — phone drawer", () => {
  it("shows a modal drawer with its own header, without repeating the Catalog heading in the list", () => {
    setSidebar(false)
    openDrawer()
    render(<CatalogSidebar />)
    const dialog = drawer()!
    expect(dialog.getAttribute("aria-modal")).toBe("true")
    expect(within(dialog).getAllByText("Catalog")).toHaveLength(1) // the header only
    expect(within(dialog).getByRole("button", { name: /All photos/ })).toBeInTheDocument()
  })

  it("closes with the X button, the backdrop, Escape and the browser Back", () => {
    setSidebar(false)
    openDrawer()
    render(<CatalogSidebar />)
    const buttons = screen.getAllByRole("button", { name: "Close catalog" })
    expect(buttons).toHaveLength(2) // backdrop and header button
    fireEvent.click(buttons[1])
    expect(ui().mobileSidebarOpen).toBe(false)

    openDrawer()
    fireEvent.click(screen.getAllByRole("button", { name: "Close catalog" })[0])
    expect(ui().mobileSidebarOpen).toBe(false)

    openDrawer()
    escape()
    expect(ui().mobileSidebarOpen).toBe(false)

    openDrawer()
    let handled = false
    act(() => void (handled = request("back", undefined)))
    expect(handled).toBe(true)
    expect(ui().mobileSidebarOpen).toBe(false)
  })

  it("leaves the drawer open when something inside already used Escape", () => {
    setSidebar(false)
    openDrawer()
    render(<CatalogSidebar />)
    const used = new KeyboardEvent("keydown", { key: "Escape", cancelable: true })
    used.preventDefault()
    act(() => void document.dispatchEvent(used))
    escape({ key: "Enter" })
    expect(ui().mobileSidebarOpen).toBe(true)
  })

  it("closes after choosing a collection or All photos, so the result is visible", () => {
    setSidebar(false)
    openDrawer()
    render(<CatalogSidebar />)
    fireEvent.click(screen.getByRole("button", { name: /^Trips/ }))
    expect(catalog().filter.collectionId).toBe(catalog().collections[0].id)
    expect(ui().mobileSidebarOpen).toBe(false)
    openDrawer()
    fireEvent.click(screen.getByRole("button", { name: /All photos/ }))
    expect(catalog().filter.collectionId).toBeNull()
    expect(ui().mobileSidebarOpen).toBe(false)
  })

  it("stays open while a filter such as a colour label is changed", () => {
    setSidebar(false)
    openDrawer()
    render(<CatalogSidebar />)
    fireEvent.click(screen.getByRole("button", { name: "Filter Red label" }))
    expect(catalog().filter.labels).toEqual(["red"])
    expect(ui().mobileSidebarOpen).toBe(true)
  })
})
