/** The right panel on desktop: beside the canvas, or floating over it between 1024 and 1079 px. */
import { describe, it, expect, afterEach, beforeEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"

await mockModule("@/features/develop/components/edit-panel", () => ({
  AdjustmentPanel: () => <p>adjustments</p>
}))

import { useAppStore } from "@/app/stores"
import { DesktopAdjustmentPanel } from "../../../components/DesktopAdjustmentPanel"

const ui = () => useAppStore.getState().ui
beforeEach(() => {
  useAppStore.setState(useAppStore.getInitialState(), true)
})
afterEach(cleanup)

const wrapper = (container: HTMLElement) => container.firstElementChild as HTMLElement

describe("DesktopAdjustmentPanel", () => {
  it("shows the adjustments, with no close row while docked", () => {
    const { container } = render(<DesktopAdjustmentPanel />)
    expect(screen.getByText("adjustments")).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull()
    expect(wrapper(container).className).toContain("md:hidden")
  })

  it("is shown beside the canvas from 1080 px only while the panel is open", () => {
    const { container } = render(<DesktopAdjustmentPanel />)
    const open = ui().panelOpen
    expect(wrapper(container).className).toContain(open ? "wide:flex" : "wide:hidden")
    act(() => useAppStore.setState(s => ({ ui: { ...s.ui, panelOpen: !open } })))
    expect(wrapper(container).className).toContain(open ? "wide:hidden" : "wide:flex")
  })

  it("floating: shows its own Close button, which closes it", () => {
    const { container } = render(<DesktopAdjustmentPanel />)
    act(() => ui().setRightPanelFloating(true))
    expect(wrapper(container).className).toContain("md:flex")
    fireEvent.click(screen.getByRole("button", { name: "Close" }))
    expect(ui().rightPanelFloating).toBe(false)
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull()
  })

  it("floating: Escape closes it unless something inside already used the key", () => {
    render(<DesktopAdjustmentPanel />)
    act(() => ui().setRightPanelFloating(true))
    const used = new KeyboardEvent("keydown", { key: "Escape", cancelable: true })
    used.preventDefault()
    document.dispatchEvent(used)
    expect(ui().rightPanelFloating).toBe(true)
    fireEvent.keyDown(document, { key: "a" })
    expect(ui().rightPanelFloating).toBe(true)
    fireEvent.keyDown(document, { key: "Escape" })
    expect(ui().rightPanelFloating).toBe(false)
  })

  it("does not listen for Escape while docked, nor after unmount", () => {
    const { unmount } = render(<DesktopAdjustmentPanel />)
    fireEvent.keyDown(document, { key: "Escape" })
    act(() => ui().setRightPanelFloating(true))
    unmount()
    fireEvent.keyDown(document, { key: "Escape" })
    expect(ui().rightPanelFloating).toBe(true)
  })
})
