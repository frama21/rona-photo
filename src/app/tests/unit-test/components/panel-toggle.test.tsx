/** The canvas toolbar's button that opens and closes the floating right panel. */
import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { useAppStore } from "@/app/stores"
import { TooltipProvider } from "@/shared/components/ui"
import { PanelToggle } from "@/shared/components/PanelToggle"

const renderToggle = (className?: string) =>
  render(
    <TooltipProvider>
      <PanelToggle className={className} />
    </TooltipProvider>
  )

beforeEach(() => useAppStore.setState(useAppStore.getInitialState(), true))
afterEach(cleanup)

describe("PanelToggle", () => {
  it("shows the panel on press and flips its label and pressed state", () => {
    renderToggle()
    const show = screen.getByRole("button", { name: "Show side panel" })
    expect(show.getAttribute("aria-pressed")).toBe("false")
    fireEvent.click(show)
    expect(useAppStore.getState().ui.rightPanelFloating).toBe(true)
    const hide = screen.getByRole("button", { name: "Hide side panel" })
    expect(hide.getAttribute("aria-pressed")).toBe("true")
    fireEvent.click(hide)
    expect(useAppStore.getState().ui.rightPanelFloating).toBe(false)
  })

  it("is visible only between the medium and wide layouts unless the caller sets its own class", () => {
    const { container, unmount } = renderToggle()
    expect(container.querySelector("span")?.className).toBe("hidden md:inline-flex wide:hidden")
    unmount()
    const custom = renderToggle("inline-flex")
    expect(custom.container.querySelector("span")?.className).toBe("inline-flex")
  })
})
