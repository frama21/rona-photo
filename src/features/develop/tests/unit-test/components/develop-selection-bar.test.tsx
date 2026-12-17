/** Develop's selection bar: Sync and Auto-sync for several selected photos. */
import { describe, it, expect, afterEach, beforeEach } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { useAppStore } from "@/app/stores"
import { resetStore } from "@/test/store-test-utils"
import { DevelopSelectionBar } from "../../../components/DevelopSelectionBar"

beforeEach(() => {
  resetStore(["a", "b", "c"])
  useAppStore.getState().catalog.clearSelection()
})
afterEach(cleanup)

const select = (ids: string[]) => act(() => useAppStore.getState().catalog.selectAll(ids))

describe("DevelopSelectionBar", () => {
  it("is absent for no photo or one photo", () => {
    const { container } = render(<DevelopSelectionBar />)
    expect(container.textContent).toBe("")
    select(["a"])
    expect(container.textContent).toBe("")
  })

  it("with two or more photos it counts them and opens the preset sync dialog from Sync", () => {
    render(<DevelopSelectionBar />)
    select(["a", "b", "c"])
    expect(screen.getByRole("toolbar").textContent).toContain("3 selected")
    fireEvent.click(screen.getByRole("button", { name: "Sync…" }))
    expect(useAppStore.getState().ui.presetSyncOpen).toBe(true)
  })

  it("Auto sync is a toggle that lights up while armed", () => {
    render(<DevelopSelectionBar />)
    select(["a", "b"])
    const auto = () => screen.getByRole("button", { name: "Auto sync" })
    expect(auto().getAttribute("aria-pressed")).toBe("false")
    fireEvent.click(auto())
    expect(useAppStore.getState().ui.autoSync).toBe(true)
    expect(auto().getAttribute("aria-pressed")).toBe("true")
    fireEvent.click(auto())
    expect(useAppStore.getState().ui.autoSync).toBe(false)
  })

  it("cancel (and Escape) clears the selection", () => {
    render(<DevelopSelectionBar />)
    select(["a", "b"])
    fireEvent.keyDown(document, { key: "Escape" })
    expect(useAppStore.getState().catalog.selectedImageIds).toEqual([])
    expect(screen.queryByRole("toolbar")).toBeNull()
  })
})
