/** The right-hand metadata panel: collapsed rail, floating mode, the empty state and one section per kind of data. */
import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { resetStore } from "@/test/store-test-utils"
import { useAppStore } from "@/app/stores"
import { MetadataPanel } from "../../../components/MetadataPanel/MetadataPanel"

const ui = () => useAppStore.getState().ui
const setUi = (panelOpen: boolean, floating = false) =>
  act(
    () =>
      void useAppStore.setState(s => {
        s.ui.panelOpen = panelOpen
        s.ui.rightPanelFloating = floating
      })
  )
const showPhoto = (id: string) => act(() => useAppStore.getState().catalog.focusImage(id))
const escape = (init: KeyboardEventInit = {}) => {
  const e = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true, ...init })
  act(() => void document.dispatchEvent(e))
}

beforeEach(() => {
  resetStore(["a", "b"])
  useAppStore.setState(s => void (s.catalog.images[1].metadata.title = "Second title"))
})
afterEach(cleanup)

describe("MetadataPanel — collapsed", () => {
  it("leaves a rail with a button that reopens the panel", () => {
    setUi(false)
    render(<MetadataPanel />)
    expect(screen.queryByRole("complementary") === null).toBe(true)
    fireEvent.click(screen.getByRole("button", { name: "Show metadata panel" }))
    expect(ui().panelOpen).toBe(true)
  })

  it("shows the panel instead of the rail while it floats over a narrow window", () => {
    setUi(false, true)
    render(<MetadataPanel />)
    expect(screen.getByRole("complementary", { name: "Metadata panel" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Show metadata panel" }) === null).toBe(true)
  })
})

describe("MetadataPanel — open", () => {
  it("says so when no photo is shown", () => {
    setUi(true)
    act(() => useAppStore.setState(s => void (s.catalog.activeImageId = null)))
    render(<MetadataPanel />)
    expect(screen.getByText("No image selected")).toBeInTheDocument()
    expect(screen.queryByText("EXIF") === null).toBe(true)
  })

  it("shows every section for the active photo", () => {
    setUi(true)
    showPhoto("a")
    render(<MetadataPanel />)
    for (const name of ["Catalog", "Info", "EXIF", "Keywords", "File"])
      expect(screen.getByRole("button", { name })).toBeInTheDocument()
    expect(screen.getByText("a.jpg", { selector: "span[title]" })).toBeInTheDocument() // File section
    expect(screen.getByLabelText("Title")).toBeInTheDocument() // Info section
    expect(screen.getByText("Camera")).toBeInTheDocument() // EXIF section
    expect(screen.getByRole("textbox", { name: "Add keywords" })).toBeInTheDocument()
  })

  it("starts the sections over for another photo, so no half-typed text carries across", () => {
    setUi(true)
    showPhoto("a")
    render(<MetadataPanel />)
    expect((screen.getByLabelText("Title") as HTMLInputElement).value).toBe("")
    showPhoto("b")
    expect((screen.getByLabelText("Title") as HTMLInputElement).value).toBe("Second title")
    expect(screen.getByText("b.jpg", { selector: "span[title]" })).toBeInTheDocument()
  })

  it("collapses to the rail with the hide button", () => {
    setUi(true)
    render(<MetadataPanel />)
    fireEvent.click(screen.getByRole("button", { name: "Hide metadata panel" }))
    expect(ui().panelOpen).toBe(false)
    expect(screen.getByRole("button", { name: "Show metadata panel" })).toBeInTheDocument()
  })
})

describe("MetadataPanel — floating", () => {
  it("the hide button only stops the floating, leaving the docked state alone", () => {
    setUi(true, true)
    render(<MetadataPanel />)
    fireEvent.click(screen.getByRole("button", { name: "Hide metadata panel" }))
    expect(ui().rightPanelFloating).toBe(false)
    expect(ui().panelOpen).toBe(true)
  })

  it("closes on Escape, unless something inside already used the key", () => {
    setUi(true, true)
    render(<MetadataPanel />)
    escape({ key: "Enter" })
    expect(ui().rightPanelFloating).toBe(true)
    const used = new KeyboardEvent("keydown", { key: "Escape", cancelable: true })
    used.preventDefault()
    act(() => void document.dispatchEvent(used))
    expect(ui().rightPanelFloating).toBe(true)
    escape()
    expect(ui().rightPanelFloating).toBe(false)
  })

  it("stops listening for Escape once unmounted", () => {
    setUi(true, true)
    const { unmount } = render(<MetadataPanel />)
    unmount()
    escape()
    expect(ui().rightPanelFloating).toBe(true)
  })
})
