/** The top bar (UID §5.2): sidebar toggle, mode tabs, screen actions, Help, Settings, Import and Export. */
import { describe, it, expect, afterEach, beforeEach, mock } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { lazy } from "react"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"

// No feature modals are needed to draw the bar (MODALS is a glob over every feature).
mock.module("@/app/modals/constants", () => ({ MODALS: [] }))
let releaseActions: () => void = () => {}
const actionsChunk = new Promise<void>(r => (releaseActions = r))
const DevelopActions = lazy(async () => {
  await actionsChunk
  return { default: () => <button type="button">Undo</button> }
})
await mockModule("@/app/router/helpers", () => ({
  routeForView: (view: string) => ({ navbarActions: view === "develop" ? DevelopActions : undefined })
}))

import { useAppStore } from "@/app/stores"
import { TooltipProvider } from "@/shared/components/ui"
import { resetStore } from "@/test/store-test-utils"
import { TopNavbar } from "../../../router/layouts/navbar/TopNavbar"

beforeEach(() => {
  resetStore(["a", "b"])
  // A fresh project opens with nothing selected or active.
  useAppStore.setState(s => ({ catalog: { ...s.catalog, activeImageId: null, selectedImageIds: [] } }))
})
afterEach(cleanup)

const mount = () =>
  render(
    <TooltipProvider>
      <TopNavbar />
    </TooltipProvider>
  )
const ui = () => useAppStore.getState().ui
const btn = (name: string) => screen.getByRole("button", { name })
const isDisabled = (el: HTMLElement) =>
  el.hasAttribute("disabled") || el.getAttribute("aria-disabled") === "true" || el.hasAttribute("data-disabled")
const all = (name: string) => screen.getAllByRole("button", { name })

describe("TopNavbar in Library", () => {
  beforeEach(() => act(() => ui().setView("library")))

  it("collapses and expands the catalog sidebar and relabels its toggle", () => {
    mount()
    const open = ui().sidebarOpen
    fireEvent.click(btn(open ? "Collapse sidebar" : "Expand sidebar"))
    expect(ui().sidebarOpen).toBe(!open)
    expect(btn(open ? "Expand sidebar" : "Collapse sidebar")).toBeTruthy()
  })

  it("has no way back and no screen actions in Library", () => {
    mount()
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull()
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull()
  })

  it("Help opens Settings on Shortcuts, Settings opens it plain", () => {
    mount()
    fireEvent.click(btn("Keyboard shortcuts"))
    expect(ui().settingsOpen).toBe(true)
    expect(ui().settingsSection).toBe("shortcuts")
    act(() => ui().closeModal("settings"))
    fireEvent.click(btn("Settings"))
    expect(ui().settingsOpen).toBe(true)
    expect(ui().settingsSection).not.toBe("shortcuts")
  })

  it("both Import buttons (phone icon and desktop label) open the import dialog", () => {
    mount()
    const imports = all("Import photos")
    expect(imports).toHaveLength(2)
    for (const b of imports) {
      fireEvent.click(b)
      expect(ui().importDialogOpen).toBe(true)
      act(() => ui().closeModal("import"))
    }
  })

  it("Export is disabled until a photo is selected or active, then opens the export dialog", () => {
    mount()
    for (const b of all("Export")) expect(isDisabled(b)).toBe(true)
    act(() => useAppStore.getState().catalog.selectAll(["a"]))
    for (const b of all("Export")) expect(isDisabled(b)).toBe(false)
    fireEvent.click(all("Export")[1] as HTMLElement)
    expect(ui().exportDialogOpen).toBe(true)
  })

  it("Export is also enabled by an active photo alone, from either button", () => {
    act(() => useAppStore.getState().catalog.focusImage("a"))
    mount()
    fireEvent.click(all("Export")[0] as HTMLElement)
    expect(ui().exportDialogOpen).toBe(true)
  })

  it("the Library tab is current, and Develop is disabled without an active photo", () => {
    mount()
    expect(screen.getByRole("tab", { name: "Library" }).getAttribute("aria-selected")).toBe("true")
    expect(isDisabled(screen.getByRole("tab", { name: "Develop" }))).toBe(true)
  })

  it("the Develop tab opens Develop once a photo is active", () => {
    act(() => useAppStore.getState().catalog.focusImage("a"))
    mount()
    fireEvent.click(screen.getByRole("tab", { name: "Develop" }))
    expect(ui().view).toBe("develop")
  })
})

describe("TopNavbar in Develop", () => {
  beforeEach(() => {
    act(() => {
      useAppStore.getState().catalog.focusImage("a")
      ui().setView("develop")
    })
  })

  it("has a Back button to Library instead of the sidebar toggle and the Import buttons", () => {
    mount()
    expect(screen.queryByRole("button", { name: /sidebar/ })).toBeNull()
    expect(screen.queryByRole("button", { name: "Import photos" })).toBeNull()
    fireEvent.click(btn("Back"))
    expect(ui().view).toBe("library")
  })

  it("holds a placeholder for the screen's actions while they load, then shows them", async () => {
    const { container } = mount()
    const placeholder = () => container.querySelector("[aria-hidden='true'].animate-delayed-in")
    expect(placeholder()).not.toBeNull()
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull()
    await act(async () => releaseActions())
    expect(screen.getByRole("button", { name: "Undo" })).toBeTruthy()
    expect(placeholder()).toBeNull()
  })

  it("selects the Develop tab and goes back to Library from the Library tab", () => {
    mount()
    expect(screen.getByRole("tab", { name: "Develop" }).getAttribute("aria-selected")).toBe("true")
    fireEvent.click(screen.getByRole("tab", { name: "Library" }))
    expect(ui().view).toBe("library")
  })
})
