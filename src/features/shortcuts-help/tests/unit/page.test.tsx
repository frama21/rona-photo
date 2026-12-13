import { describe, it, expect, beforeEach, afterEach } from "vitest"
import { act, cleanup, render, screen } from "@testing-library/react"
import { useAppStore } from "@/app/stores"
import { ShortcutsHelpDialog } from "../../pages/ShortcutsHelpPage"

beforeEach(() => useAppStore.setState(useAppStore.getInitialState(), true))
afterEach(cleanup)

describe("ShortcutsHelpDialog", () => {
  it("lists the groups, rebinds on click, and offers a reset once a shortcut is custom", async () => {
    render(<ShortcutsHelpDialog />)
    act(() => useAppStore.getState().ui.openModal("shortcuts-help"))
    await screen.findByRole("dialog")
    expect(screen.getAllByRole("region").length).toBeGreaterThanOrEqual(5)
    expect(screen.queryByRole("button", { name: /reset shortcuts/i })).toBeNull()

    const rebind = screen.getAllByRole("button", { name: /rebind/i })[0]
    act(() => rebind.click())
    expect(rebind.textContent).toMatch(/press/i)
    act(() => void window.dispatchEvent(new KeyboardEvent("keydown", { key: "F9", bubbles: true })))
    await screen.findByRole("button", { name: /reset shortcuts/i })
    expect(screen.getAllByText(/custom/i).length).toBeGreaterThan(0)
  })
})
